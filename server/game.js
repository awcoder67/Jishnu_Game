import { DECK, TROOPS, TOWER_HP } from "./rules.js";

let nextEntityId = 1;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function makePlayer(id, side, bot = false) {
  return { id, side, bot, elixir: 5, hand: DECK.slice(0, 4), drawIndex: 4, aiClock: 1.2 };
}

function makeTower(side, lane, x, y, kind) {
  const hp = kind === "king" ? TOWER_HP.king : TOWER_HP.side;
  return { id: `tower-${nextEntityId++}`, side, lane, x, y, kind, hp, maxHp: hp, cooldown: 0 };
}

export function createGame(id, blueId, redId, bot = false) {
  const towers = [
    makeTower("red", "king", 500, 70, "king"),
    makeTower("red", "left", 275, 145, "side"),
    makeTower("red", "right", 725, 145, "side"),
    makeTower("blue", "king", 500, 930, "king"),
    makeTower("blue", "left", 275, 855, "side"),
    makeTower("blue", "right", 725, 855, "side")
  ];
  return {
    id,
    players: { blue: makePlayer(blueId, "blue"), red: makePlayer(redId, "red", bot) },
    towers,
    troops: [],
    effects: [],
    elapsed: 0,
    status: "playing",
    winner: null,
    nextBotAction: 1.8
  };
}

export function deploy(game, side, cardId, x, y) {
  const player = game.players[side];
  const troopData = TROOPS[cardId];
  if (!player || game.status !== "playing" || !troopData) return { ok: false, reason: "That card cannot be deployed." };
  if (!player.hand.includes(cardId)) return { ok: false, reason: "That card is not in your hand." };
  if (player.elixir + 0.0001 < troopData.cost) return { ok: false, reason: "Not enough elixir." };
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 60 || x > 940 || y < 70 || y > 930) {
    return { ok: false, reason: "Choose a valid deployment point." };
  }
  if ((side === "blue" && y < 535) || (side === "red" && y > 465)) {
    return { ok: false, reason: "Deploy on your half of the arena." };
  }
  player.elixir -= troopData.cost;
  player.hand.splice(player.hand.indexOf(cardId), 1);
  player.hand.push(DECK[player.drawIndex % DECK.length]);
  player.drawIndex += 1;
  game.troops.push({
    id: `troop-${nextEntityId++}`, cardId, side,
    x: Math.round(x), y: Math.round(y),
    hp: troopData.hp, maxHp: troopData.hp, cooldown: 0, slow: 1
  });
  return { ok: true };
}

function addEffect(game, x1, y1, x2, y2, color) {
  game.effects.push({ id: nextEntityId++, x1, y1, x2, y2, color, life: 0.24 });
}

function resolveAttack(game, attacker, target, troopData) {
  if (troopData.projectile) addEffect(game, attacker.x, attacker.y, target.x, target.y, troopData.color);
  const damage = troopData.damage * (attacker.armorDamage || 1);
  const targets = troopData.splash
    ? game.troops.filter(t => t.side !== attacker.side && Math.hypot(t.x - target.x, t.y - target.y) <= troopData.splash)
    : [target];
  for (const victim of targets) {
    if (victim.hp <= 0) continue;
    const victimData = TROOPS[victim.cardId];
    victim.hp -= damage * (victimData?.armor ?? 1);
    if (troopData.slow && victim.hp > 0) victim.slow = troopData.slow;
  }
  if (troopData.towerOnly && target.kind) target.hp -= damage;
}

function targetTower(game, side, troop) {
  const enemy = side === "blue" ? "red" : "blue";
  const enemyTowers = game.towers.filter(t => t.side === enemy && t.hp > 0);
  const lane = troop.x < 500 ? "left" : "right";
  const sideTower = enemyTowers.find(t => t.lane === lane);
  return sideTower || enemyTowers.find(t => t.kind === "king") || enemyTowers[0];
}

function updateBot(game, dt) {
  const bot = game.players.red;
  if (!bot?.bot || game.status !== "playing") return;
  bot.aiClock -= dt;
  if (bot.aiClock > 0) return;
  const threatened = game.troops.filter(t => t.side === "blue");
  const card = bot.hand
    .map(id => ({ id, data: TROOPS[id] }))
    .filter(item => item.data && item.data.cost <= bot.elixir)
    .sort((a, b) => {
      const score = item => (threatened.length && item.data.range > 90 ? 2 : 0) + (item.data.hp > 900 ? 1 : 0) - item.data.cost * 0.14;
      return score(b) - score(a);
    })[0];
  if (card) {
    const laneX = threatened.length ? (threatened[0].x < 500 ? 275 : 725) : (Math.random() < 0.5 ? 275 : 725);
    const x = clamp(laneX + (Math.random() * 70 - 35), 90, 910);
    const y = clamp(205 + Math.random() * 190, 80, 455);
    deploy(game, "red", card.id, x, y);
  }
  bot.aiClock = 1.8 + Math.random() * 1.1;
}

export function tickGame(game, dt) {
  if (game.status !== "playing") return;
  dt = Math.min(dt, 0.25);
  game.elapsed += dt;
  const regen = game.elapsed >= 120 ? 0.72 : 0.36;
  for (const player of Object.values(game.players)) player.elixir = Math.min(10, player.elixir + regen * dt);
  updateBot(game, dt);

  for (const troop of game.troops) {
    if (troop.hp <= 0) continue;
    const data = TROOPS[troop.cardId];
    troop.cooldown = Math.max(0, troop.cooldown - dt);
    if (troop.slow < 1) troop.slow = Math.min(1, troop.slow + dt * 0.22);
    const enemyTroops = game.troops
      .filter(other => other.side !== troop.side && other.hp > 0)
      .sort((a, b) => Math.hypot(a.x - troop.x, a.y - troop.y) - Math.hypot(b.x - troop.x, b.y - troop.y));
    const target = !data.towerOnly ? enemyTroops.find(other => Math.hypot(other.x - troop.x, other.y - troop.y) <= data.range) : null;
    const tower = target ? null : targetTower(game, troop.side, troop);
    const attackTarget = target || (tower && Math.hypot(tower.x - troop.x, tower.y - troop.y) <= data.range ? tower : null);
    if (attackTarget) {
      if (troop.cooldown === 0) {
        resolveAttack(game, troop, attackTarget, data);
        troop.cooldown = data.rate;
      }
      continue;
    }

    let targetX = tower?.x ?? 500;
    let targetY = tower?.y ?? (troop.side === "blue" ? 80 : 920);
    const hasCrossed = troop.side === "blue" ? troop.y < 500 : troop.y > 500;
    if (!hasCrossed) {
      targetX = Math.abs(troop.x - 275) < Math.abs(troop.x - 725) ? 275 : 725;
      targetY = troop.side === "blue" ? 470 : 530;
    }
    const dx = targetX - troop.x;
    const dy = targetY - troop.y;
    const length = Math.hypot(dx, dy) || 1;
    const step = data.speed * troop.slow * dt;
    troop.x += dx / length * step;
    troop.y += dy / length * step;
  }

  for (const tower of game.towers) {
    if (tower.hp <= 0) continue;
    tower.cooldown = Math.max(0, tower.cooldown - dt);
    const target = game.troops
      .filter(t => t.side !== tower.side && t.hp > 0 && Math.hypot(t.x - tower.x, t.y - tower.y) <= (tower.kind === "king" ? 250 : 220))
      .sort((a, b) => Math.hypot(a.x - tower.x, a.y - tower.y) - Math.hypot(b.x - tower.x, b.y - tower.y))[0];
    if (target && tower.cooldown === 0) {
      target.hp -= tower.kind === "king" ? 105 : 82;
      tower.cooldown = 0.85;
      addEffect(game, tower.x, tower.y, target.x, target.y, tower.side === "blue" ? 0x6bb8ff : 0xff807b);
    }
  }

  game.troops = game.troops.filter(t => t.hp > 0);
  game.effects = game.effects.filter(effect => (effect.life -= dt) > 0);
  for (const tower of game.towers) tower.hp = Math.max(0, tower.hp);
  const blueKing = game.towers.find(t => t.side === "blue" && t.kind === "king");
  const redKing = game.towers.find(t => t.side === "red" && t.kind === "king");
  if (blueKing.hp <= 0 || redKing.hp <= 0 || game.elapsed >= 180) {
    game.status = "ended";
    game.winner = blueKing.hp === redKing.hp
      ? null
      : (redKing.hp <= 0 ? "blue" : blueKing.hp <= 0 ? "red" : score(game, "blue") >= score(game, "red") ? "blue" : "red");
  }
}

function score(game, side) {
  return game.towers.filter(t => t.side === side).reduce((sum, t) => sum + t.hp, 0);
}

export function publicState(game) {
  return {
    id: game.id, status: game.status, winner: game.winner, elapsed: game.elapsed,
    players: Object.fromEntries(Object.entries(game.players).map(([side, player]) => [side, {
      id: player.id, bot: player.bot, elixir: player.elixir, hand: player.hand,
      nextCard: DECK[player.drawIndex % DECK.length]
    }])),
    towers: game.towers, troops: game.troops, effects: game.effects
  };
}
