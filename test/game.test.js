import test from "node:test";
import assert from "node:assert/strict";
import { createGame, deploy, publicState, tickGame } from "../server/game.js";

function game() {
  return createGame("test-game", "blue-player", "red-player", true);
}

test("valid deployment spends elixir and rotates the next card into hand", () => {
  const match = game();
  const initialHand = [...match.players.blue.hand];
  const result = deploy(match, "blue", "swordsman", 275, 800);
  assert.deepEqual(result, { ok: true });
  assert.equal(match.players.blue.elixir, 2);
  assert.equal(match.players.blue.hand.includes("swordsman"), false);
  assert.equal(match.players.blue.hand.at(-1), "assassin");
  assert.equal(match.troops[0].cardId, "swordsman");
  assert.equal(initialHand.length, 4);
});

test("deployment rejects cards outside the hand, unaffordable cards, and enemy territory", () => {
  const match = game();
  assert.equal(deploy(match, "blue", "swordsman", 275, 200).reason, "Deploy on your half of the arena.");
  assert.equal(deploy(match, "blue", "dragon", 275, 800).ok, false);
  assert.equal(deploy(match, "blue", "giant", 275, 800).ok, true);
  assert.equal(deploy(match, "blue", "swordsman", 275, 800).ok, false);
  assert.equal(match.troops.length, 1);
});

test("elixir regenerates, remains capped, and is doubled in the final phase", () => {
  const match = game();
  match.players.blue.elixir = 9.9;
  for (let i = 0; i < 3; i++) tickGame(match, 0.1);
  assert.equal(match.players.blue.elixir, 10);
  match.elapsed = 120;
  match.players.blue.elixir = 1;
  for (let i = 0; i < 10; i++) tickGame(match, 0.1);
  assert.ok(Math.abs(match.players.blue.elixir - 1.72) < 1e-9);
});

test("public state includes the next card without exposing server-only player fields", () => {
  const match = game();
  const state = publicState(match);
  assert.equal(state.players.blue.nextCard, "assassin");
  assert.equal("drawIndex" in state.players.blue, false);
  assert.equal("aiClock" in state.players.red, false);
});
