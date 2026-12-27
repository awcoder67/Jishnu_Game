import Phaser from "phaser";
import { io } from "socket.io-client";
import { ArenaScene } from "./game/ArenaScene.js";
import { cards, deck } from "./game/cards.js";
import { playTone, setSoundEnabled } from "./sound.js";
import "./styles.css";

const $ = selector => document.querySelector(selector);
const socket = io({ autoConnect: true });
const arena = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "arena",
  width: 1000,
  height: 1000,
  backgroundColor: "#244d40",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, pixelArt: false },
  scene: [ArenaScene]
});

const profileDefaults = { name: "Wayfarer", level: 1, xp: 0, trophies: 0, gold: 250, wins: 0, losses: 0, sound: true, lastReward: "" };
let profile;
try {
  profile = { ...profileDefaults, ...JSON.parse(localStorage.getItem("kingdom-clash-profile") || "{}") };
} catch (error) {
  console.warn("Saved profile could not be read; starting a fresh profile.", error);
  profile = { ...profileDefaults };
}
let side = "blue";
let currentHand = [];
let selectedCard = null;
let currentState = null;
let lastResultGame = null;
let activeGameId = null;
let lastToastTimer;
let renderedHand = null;

function saveProfile() {
  localStorage.setItem("kingdom-clash-profile", JSON.stringify(profile));
  renderProfile();
}

function renderProfile() {
  $("#player-name").textContent = profile.name;
  $("#player-level").textContent = `Level ${profile.level} · ${profile.trophies} trophies`;
  $("#gold-count").textContent = profile.gold;
  renderPreview();
}

function renderPreview() {
  $("#preview-cards").innerHTML = deck.slice(0, 4).map(id => cardMarkup(id, true)).join("");
}

function cardMarkup(id, compact = false) {
  const card = cards[id];
  return `<div class="card-art ${card.tone} ${compact ? "compact" : ""}">
    <span class="card-cost">${card.cost}</span><span class="card-symbol">${card.icon}</span>
    <span class="card-name">${card.name}</span>${compact ? "" : `<span class="card-role">${card.role}</span>`}
  </div>`;
}

function showToast(message, kind = "") {
  const toast = $("#toast");
  toast.textContent = message;
  toast.className = `toast show ${kind}`;
  clearTimeout(lastToastTimer);
  lastToastTimer = setTimeout(() => { toast.className = "toast"; }, 2300);
}

function showHome() {
  $("#battle-screen").classList.add("hidden");
  $("#home-screen").classList.remove("hidden");
  $("#modal-root").innerHTML = "";
  selectedCard = null;
  currentState = null;
  activeGameId = null;
  currentHand = [];
  socket.emit("match:leave");
}

function startMatch(mode) {
  selectedCard = null;
  currentState = null;
  activeGameId = null;
  currentHand = [];
  renderedHand = null;
  lastResultGame = null;
  $("#home-screen").classList.add("hidden");
  $("#battle-screen").classList.remove("hidden");
  $("#multiplayer-button").dataset.waitingFallback = mode === "multiplayer" ? "true" : "false";
  $("#match-mode").textContent = mode === "training" ? "VS COMPUTER" : "RANKED MATCH";
  $("#opponent-label").textContent = mode === "training" ? "The Hollow Knight" : "Finding a rival…";
  $("#match-timer").textContent = "03:00";
  $("#elixir-value").innerHTML = '5.0 <small>/ 10</small>';
  $("#elixir-fill").style.width = "50%";
  $("#ally-tower-count").textContent = "3 towers";
  $("#enemy-tower-count").textContent = "3 towers";
  renderHand();
  $("#battle-banner").classList.add("hidden");
  $("#connection-label").textContent = "CONNECTING";
  updateSelection();
  socket.emit("match:join", { mode });
}

function renderHand() {
  const handSignature = currentHand.join("|");
  if (handSignature === renderedHand) return;
  renderedHand = handSignature;
  const hand = $("#hand-cards");
  hand.innerHTML = currentHand.map(id => `<button class="battle-card ${cards[id].tone} ${selectedCard === id ? "selected" : ""}" data-card="${id}" aria-label="Select ${cards[id].name}, costs ${cards[id].cost} elixir">${cardMarkup(id)}</button>`).join("");
  hand.querySelectorAll(".battle-card").forEach(button => {
    button.addEventListener("click", () => selectCard(button.dataset.card));
    button.addEventListener("dragstart", event => {
      selectedCard = button.dataset.card;
      event.dataTransfer?.setData("text/plain", selectedCard);
      updateSelection();
    });
  });
  const nextId = currentState?.players?.[side]?.nextCard;
  const next = cards[nextId];
  $("#next-card").innerHTML = `<span class="next-label">NEXT</span><div class="next-icon">${next?.icon || "✦"}</div><span class="next-name">${next?.name || ""}</span>`;
}

function selectCard(id) {
  if (!currentHand.includes(id)) return;
  selectedCard = selectedCard === id ? null : id;
  updateSelection();
}

function updateSelection() {
  document.querySelectorAll(".battle-card").forEach(button => button.classList.toggle("selected", button.dataset.card === selectedCard));
  $("#deploy-hint").textContent = selectedCard ? `Deploy ${cards[selectedCard].name} on your half` : "Choose a card, then deploy on your side";
  $("#arena").classList.toggle("placing", !!selectedCard);
}

function deployAt(point) {
  if (!selectedCard || !currentState || currentState.status !== "playing") return;
  const player = currentState.players[side];
  if (!player || player.elixir < cards[selectedCard].cost) {
    showToast("Not enough elixir yet.", "error");
    playTone("error");
    return;
  }
  const validSide = side === "blue" ? point.y >= 535 : point.y <= 465;
  if (!validSide) {
    showToast("Deploy units on your side of the river.", "error");
    playTone("error");
    return;
  }
  socket.emit("troop:deploy", { cardId: selectedCard, x: point.x, y: point.y });
  selectedCard = null;
  updateSelection();
}

function updateBattle(state) {
  if (!state || !activeGameId || state.id !== activeGameId) return;
  currentState = state;
  arena.events.emit("game:state", state);
  const player = state.players[side];
  if (!player) return;
  currentHand = player.hand;
  renderHand();
  const elixir = Math.max(0, Math.min(10, player.elixir));
  $("#elixir-value").innerHTML = `${elixir.toFixed(1)} <small>/ 10</small>`;
  $("#elixir-fill").style.width = `${elixir * 10}%`;
  $("#elixir-ticks").innerHTML = Array.from({ length: 10 }, (_, index) => `<i class="${elixir >= index + 1 ? "lit" : ""}"></i>`).join("");
  const leftTime = Math.max(0, 180 - state.elapsed);
  $("#match-timer").textContent = `${String(Math.floor(leftTime / 60)).padStart(2, "0")}:${String(Math.floor(leftTime % 60)).padStart(2, "0")}`;
  const towers = state.towers;
  $("#ally-tower-count").textContent = `${towers.filter(tower => tower.side === side && tower.hp > 0).length} towers`;
  $("#enemy-tower-count").textContent = `${towers.filter(tower => tower.side !== side && tower.hp > 0).length} towers`;
  $("#connection-label").textContent = socket.connected ? "CONNECTED" : "RECONNECTING";
  if (state.status === "ended" && lastResultGame !== state.id) finishMatch(state);
}

function finishMatch(state) {
  lastResultGame = state.id;
  selectedCard = null;
  updateSelection();
  const won = state.winner === side;
  if (state.winner) {
    profile.xp += won ? 35 : 12;
    profile.gold += won ? 45 : 15;
    profile.trophies = Math.max(0, profile.trophies + (won ? 25 : -12));
    if (won) profile.wins += 1;
    else profile.losses += 1;
    if (profile.xp >= profile.level * 100) {
      profile.xp -= profile.level * 100;
      profile.level += 1;
      profile.gold += 50;
    }
    saveProfile();
  }
  playTone(won ? "victory" : "error");
  const banner = $("#battle-banner");
  banner.innerHTML = `<div class="result-icon">${won ? "♛" : "✦"}</div><small>${state.winner ? (won ? "VICTORY" : "DEFEAT") : "DRAW"}</small><strong>${state.winner ? (won ? "A crown well earned." : "The realm will remember.") : "The battle is even."}</strong><button id="return-home" class="primary-button">RETURN TO KINGDOM</button>`;
  banner.classList.remove("hidden");
  $("#return-home").addEventListener("click", showHome);
}

function openModal(title, content) {
  const root = $("#modal-root");
  root.innerHTML = `<div class="modal-scrim"><section class="modal-card" role="dialog" aria-modal="true" aria-label="${title}"><button class="modal-close" aria-label="Close">×</button><p class="eyebrow">JISHNU'S KINGDOM</p><h2>${title}</h2><div class="modal-content">${content}</div></section></div>`;
  root.querySelector(".modal-scrim").addEventListener("click", event => {
    if (event.target.classList.contains("modal-scrim")) root.innerHTML = "";
  });
  root.querySelector(".modal-close").addEventListener("click", () => { root.innerHTML = ""; });
}

function openCards() {
  const collection = deck.map(id => `<div class="collection-item">${cardMarkup(id)}<p>${cards[id].desc}</p><small>${cards[id].role} · ${cards[id].cost} elixir</small></div>`).join("");
  openModal("Card collection", `<p class="modal-subtitle">Your eight-card battle deck is ready to command.</p><div class="collection-grid">${collection}</div>`);
}

function openShop() {
  const claimed = profile.lastReward === new Date().toISOString().slice(0, 10);
  openModal("Kingdom shop", `<div class="shop-offer"><span class="offer-crest">◆</span><div><small>DAILY SUPPLY</small><h3>Traveler’s purse</h3><p>Take a little gold for the road. One free claim each day.</p></div><button id="claim-reward" class="primary-button" ${claimed ? "disabled" : ""}>${claimed ? "CLAIMED TODAY" : "CLAIM 100 GOLD"}</button></div><p class="modal-subtitle">Your treasury: ◆ <b>${profile.gold}</b></p>`);
  $("#claim-reward")?.addEventListener("click", () => {
    profile.gold += 100;
    profile.lastReward = new Date().toISOString().slice(0, 10);
    saveProfile();
    openShop();
    showToast("100 gold added to your treasury.");
  });
}

function openSettings() {
  openModal("Settings", `<div class="setting-row"><span><b>Battle sounds</b><small>Original synthesized effects</small></span><label class="toggle"><input id="sound-toggle" type="checkbox" ${profile.sound ? "checked" : ""}><span></span></label></div><div class="setting-row"><span><b>Player name</b><small>Shown on your kingdom profile</small></span><button id="rename-player" class="secondary-button small-button">EDIT NAME</button></div>`);
  $("#sound-toggle").addEventListener("change", event => {
    profile.sound = event.target.checked;
    setSoundEnabled(profile.sound);
    saveProfile();
  });
  $("#rename-player").addEventListener("click", () => {
    const name = window.prompt("Choose a player name (2–16 characters):", profile.name);
    if (name === null) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 16) return showToast("Name must be 2–16 characters.", "error");
    profile.name = trimmed;
    saveProfile();
    openSettings();
  });
}

function openProfile() {
  openModal("Your kingdom", `<div class="profile-summary"><div class="profile-avatar">♜</div><div><h3>${profile.name}</h3><p>Level ${profile.level} · ${profile.trophies} trophies</p></div></div><div class="stat-grid"><span><b>${profile.wins}</b><small>Victories</small></span><span><b>${profile.losses}</b><small>Battles lost</small></span><span><b>${profile.xp}/${profile.level * 100}</b><small>Experience</small></span></div>`);
}

$("#training-button").addEventListener("click", () => startMatch("training"));
$("#multiplayer-button").addEventListener("click", () => startMatch("multiplayer"));
$("#leave-battle").addEventListener("click", showHome);
$("#open-cards").addEventListener("click", openCards);
$(".player-chip").addEventListener("click", openProfile);
document.querySelectorAll(".nav-button").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll(".nav-button").forEach(item => item.classList.toggle("active", item === button));
  if (button.dataset.panel === "cards") openCards();
  if (button.dataset.panel === "shop") openShop();
  if (button.dataset.panel === "settings") openSettings();
}));
arena.events.on("arena:tap", deployAt);
$("#arena").addEventListener("dragover", event => event.preventDefault());
$("#arena").addEventListener("drop", event => {
  event.preventDefault();
  const cardId = event.dataTransfer?.getData("text/plain");
  if (cardId && currentHand.includes(cardId)) selectedCard = cardId;
  const rect = $("#arena").getBoundingClientRect();
  deployAt({ x: Math.round((event.clientX - rect.left) / rect.width * 1000), y: Math.round((event.clientY - rect.top) / rect.height * 1000) });
});

socket.on("connect", () => {
  $("#connection-label").textContent = "CONNECTED";
});
socket.on("disconnect", () => {
  $("#connection-label").textContent = "RECONNECTING";
  if (!$("#battle-screen").classList.contains("hidden")) showToast("Connection lost. Reconnecting…", "error");
});
socket.on("match:waiting", () => {
  $("#opponent-label").textContent = "Searching · computer match in 8 seconds";
  $("#connection-label").textContent = "MATCHMAKING";
  showToast("Looking for a rival. The computer will join if none is found.");
});
socket.on("match:started", match => {
  activeGameId = match.gameId;
  side = match.side;
  $("#opponent-label").textContent = match.opponent;
  $("#match-mode").textContent = match.mode === "training" ? "VS COMPUTER" : "RANKED MATCH";
  if (match.mode === "training" && match.opponent === "The Hollow Knight" && $("#multiplayer-button").dataset.waitingFallback === "true") {
    showToast("No rival found. The computer is taking the match.");
  }
  $("#multiplayer-button").dataset.waitingFallback = "false";
});
socket.on("match:cancelled", showHome);
socket.on("match:error", message => showToast(message, "error"));
socket.on("game:error", message => {
  showToast(message, "error");
  playTone("error");
});
socket.on("game:state", updateBattle);
setSoundEnabled(profile.sound);
renderProfile();
