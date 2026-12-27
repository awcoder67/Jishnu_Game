import Phaser from "phaser";
import { cards } from "./cards.js";

const W = 1000;
const H = 1000;
const sideColors = { blue: 0x4c9ff1, red: 0xe96168 };
const lanePositions = [275, 725];

export class ArenaScene extends Phaser.Scene {
  constructor() {
    super("ArenaScene");
    this.latest = null;
    this.seenEffects = new Set();
    this.lastRenderedState = null;
    this.troopViews = new Map();
    this.towerViews = new Map();
    this.selectedCard = null;
  }

  create() {
    this.drawTerrain();
    this.entityLayer = this.add.container(0, 0);
    this.input.on("pointerdown", pointer => {
      const x = Phaser.Math.Clamp(pointer.x, 60, 940);
      const y = Phaser.Math.Clamp(pointer.y, 60, 940);
      if (this.latest?.status === "playing") this.game.events.emit("arena:tap", { x: Math.round(x), y: Math.round(y) });
    });
    this.game.events.on("game:state", state => { this.latest = state; });
  }

  drawTerrain() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x244d40, 0x315e45, 0x27483d, 0x385d43, 1);
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const x = (i * 197 + 31) % W;
      const y = (i * 311 + 77) % H;
      if (Math.abs(y - 500) < 70) continue;
      g.fillStyle(i % 3 === 0 ? 0x487354 : 0x1d4039, 0.16);
      g.fillEllipse(x, y, 80 + (i % 5) * 12, 25 + (i % 4) * 8);
    }
    g.fillStyle(0x223d36, 0.38);
    g.fillRoundedRect(195, 40, 610, 920, 38);
    g.lineStyle(3, 0xa2c486, 0.14);
    g.strokeRoundedRect(195, 40, 610, 920, 38);

    g.fillStyle(0x4f948e, 0.88);
    g.fillRect(0, 470, W, 60);
    g.fillStyle(0x8bc4af, 0.5);
    for (let y = 476; y < 526; y += 14) {
      g.lineStyle(2, 0xb9e8d4, 0.3);
      g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 10); g.strokePath();
    }
    for (const x of lanePositions) {
      g.fillStyle(0x8d6747, 1);
      g.fillRoundedRect(x - 58, 449, 116, 102, 12);
      g.fillStyle(0xc69b65, 1);
      g.fillRoundedRect(x - 49, 452, 98, 96, 9);
      g.lineStyle(3, 0x775237, 0.9);
      for (let y = 464; y < 544; y += 19) {
        g.beginPath(); g.moveTo(x - 47, y); g.lineTo(x + 47, y); g.strokePath();
      }
      g.fillStyle(0x365750, 0.35);
      g.fillCircle(x, 451, 9); g.fillCircle(x, 549, 9);
    }
    g.lineStyle(2, 0xe1d5a1, 0.28);
    g.beginPath(); g.moveTo(220, 500); g.lineTo(780, 500); g.strokePath();
    g.fillStyle(0xf1d88a, 0.16);
    g.fillCircle(500, 500, 11);
    this.water = this.add.graphics();
    this.water.setDepth(1);
    this.time.addEvent({ delay: 700, loop: true, callback: () => this.drawWater() });
    this.drawWater();
  }

  drawWater() {
    if (!this.water) return;
    this.water.clear();
    const offset = (this.time.now / 90) % 44;
    for (let i = -1; i < 20; i++) {
      const x = i * 58 + offset;
      this.water.lineStyle(2, 0xd0f2d9, 0.19);
      this.water.beginPath(); this.water.moveTo(x, 482); this.water.lineTo(x + 22, 477); this.water.strokePath();
      this.water.beginPath(); this.water.moveTo(x + 20, 516); this.water.lineTo(x + 47, 521); this.water.strokePath();
    }
  }

  update() {
    if (!this.latest || this.latest === this.lastRenderedState) return;
    this.lastRenderedState = this.latest;
    this.drawEntities(this.latest);
  }

  makeHealthBar(width, ratio, color) {
    const bar = this.add.graphics();
    bar.fillStyle(0x17231e, 0.9); bar.fillRoundedRect(-width / 2, -4, width, 8, 3);
    bar.fillStyle(color, 1); bar.fillRoundedRect(-width / 2, -4, width * Phaser.Math.Clamp(ratio, 0, 1), 8, 3);
    return bar;
  }

  drawEntities(state) {
    this.entityLayer.removeAll(true);
    for (const tower of state.towers) {
      const color = sideColors[tower.side];
      const g = this.add.graphics();
      const radius = tower.kind === "king" ? 31 : 25;
      g.fillStyle(0x10251e, 0.25); g.fillEllipse(tower.x, tower.y + radius, radius * 2.5, 15);
      g.fillStyle(0x182b32, 1); g.fillRoundedRect(tower.x - radius, tower.y - radius, radius * 2, radius * 2, 11);
      g.fillStyle(color, 1); g.fillRoundedRect(tower.x - radius + 5, tower.y - radius + 5, radius * 2 - 10, radius * 2 - 10, 9);
      g.fillStyle(0xf5d697, 1); g.fillCircle(tower.x, tower.y - 2, radius * 0.38);
      g.fillStyle(0x5c4337, 1); g.fillTriangle(tower.x, tower.y - 12, tower.x - 8, tower.y + 8, tower.x + 8, tower.y + 8);
      g.lineStyle(2, 0xffffff, 0.55); g.strokeRoundedRect(tower.x - radius, tower.y - radius, radius * 2, radius * 2, 11);
      const health = this.makeHealthBar(tower.kind === "king" ? 76 : 62, tower.hp / tower.maxHp, 0x70e2a2);
      health.setPosition(tower.x, tower.y - radius - 7);
      this.entityLayer.add([g, health]);
    }

    for (const troop of state.troops) {
      const card = cards[troop.cardId];
      if (!card) continue;
      const color = Phaser.Display.Color.HexStringToColor(cardColor(card.tone)).color;
      const radius = troop.cardId === "giant" || troop.cardId === "dragon" ? 20 : 15;
      const g = this.add.graphics();
      g.fillStyle(0x0e201a, 0.3); g.fillEllipse(troop.x, troop.y + radius, radius * 2.1, 9);
      g.fillStyle(sideColors[troop.side], 0.32); g.fillCircle(troop.x, troop.y + 3, radius + 7);
      g.fillStyle(color, 1); g.fillCircle(troop.x, troop.y, radius);
      g.lineStyle(3, sideColors[troop.side], 1); g.strokeCircle(troop.x, troop.y, radius + 1);
      g.fillStyle(0xffffff, 0.2); g.fillCircle(troop.x - 4, troop.y - 5, radius * 0.35);
      const icon = this.add.text(troop.x, troop.y, card.icon, { fontFamily: "Arial", fontSize: `${radius + 2}px`, color: "#ffffff", stroke: "#253039", strokeThickness: 2 }).setOrigin(0.5);
      const health = this.makeHealthBar(radius * 2.7, troop.hp / troop.maxHp, 0x70e2a2);
      health.setPosition(troop.x, troop.y - radius - 8);
      this.entityLayer.add([g, icon, health]);
    }

    for (const effect of state.effects) {
      if (this.seenEffects.has(effect.id)) continue;
      this.seenEffects.add(effect.id);
      const beam = this.add.graphics().setDepth(10);
      beam.lineStyle(5, effect.color, 0.82); beam.beginPath(); beam.moveTo(effect.x1, effect.y1); beam.lineTo(effect.x2, effect.y2); beam.strokePath();
      this.tweens.add({ targets: beam, alpha: 0, duration: 230, onComplete: () => beam.destroy() });
      const impact = this.add.circle(effect.x2, effect.y2, 8, effect.color, 0.8).setDepth(11);
      this.tweens.add({ targets: impact, scale: 2, alpha: 0, duration: 260, onComplete: () => impact.destroy() });
    }
    if (this.seenEffects.size > 2000) this.seenEffects.clear();
  }
}

function cardColor(tone) {
  return ({ blue: "#4c9ff1", green: "#56b888", gold: "#d99b47", orange: "#e57549", purple: "#a77be3", pink: "#d46786", teal: "#52adb7", ice: "#66bce1" })[tone] || "#72aa91";
}
