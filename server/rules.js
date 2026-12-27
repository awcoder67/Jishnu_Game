export const DECK = [
  "swordsman", "archer", "giant", "fire-mage",
  "assassin", "dragon", "shield-knight", "frost-adept"
];

export const TROOPS = {
  swordsman: { name: "Swordsman", icon: "⚔", cost: 3, hp: 520, damage: 82, rate: 0.9, speed: 43, range: 48, radius: 15, color: 0x4ca7ff },
  archer: { name: "Archer", icon: "➶", cost: 3, hp: 340, damage: 62, rate: 1.15, speed: 38, range: 155, radius: 13, color: 0x65d49b, projectile: true },
  giant: { name: "Giant", icon: "♟", cost: 5, hp: 1550, damage: 145, rate: 1.65, speed: 20, range: 52, radius: 21, color: 0xf1a64a, towerOnly: true },
  "fire-mage": { name: "Fire Mage", icon: "✦", cost: 4, hp: 470, damage: 105, rate: 1.35, speed: 31, range: 135, radius: 15, color: 0xff794d, projectile: true, splash: 45 },
  assassin: { name: "Assassin", icon: "◆", cost: 3, hp: 310, damage: 135, rate: 0.72, speed: 58, range: 40, radius: 12, color: 0xc28bff },
  dragon: { name: "Dragon", icon: "♨", cost: 5, hp: 760, damage: 120, rate: 1.25, speed: 34, range: 125, radius: 19, color: 0xf1799e, projectile: true, splash: 34, flying: true },
  "shield-knight": { name: "Shield Knight", icon: "⬟", cost: 4, hp: 940, damage: 72, rate: 1.1, speed: 27, range: 44, radius: 17, color: 0x65c9d5, armor: 0.72 },
  "frost-adept": { name: "Frost Adept", icon: "❄", cost: 4, hp: 430, damage: 88, rate: 1.15, speed: 32, range: 145, radius: 15, color: 0x88d8ff, projectile: true, slow: 0.65 }
};

export const TOWER_HP = { king: 3600, side: 2200 };
