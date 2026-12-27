export const cards = {
  swordsman: { name: "Swordsman", icon: "⚔", cost: 3, role: "Frontline", tone: "blue", desc: "A steady blade for any battle line." },
  archer: { name: "Archer", icon: "➶", cost: 3, role: "Ranged", tone: "green", desc: "Precise shots from behind the line." },
  giant: { name: "Giant", icon: "♟", cost: 5, role: "Tank", tone: "gold", desc: "A towering threat that hunts towers." },
  "fire-mage": { name: "Fire Mage", icon: "✦", cost: 4, role: "Splash", tone: "orange", desc: "Burns clustered foes with arcane flame." },
  assassin: { name: "Assassin", icon: "◆", cost: 3, role: "Striker", tone: "purple", desc: "A swift shadow with a sharp opening strike." },
  dragon: { name: "Dragon", icon: "♨", cost: 5, role: "Flying", tone: "pink", desc: "Takes to the sky and breathes fire." },
  "shield-knight": { name: "Shield Knight", icon: "⬟", cost: 4, role: "Defender", tone: "teal", desc: "A steadfast guardian built to endure." },
  "frost-adept": { name: "Frost Adept", icon: "❄", cost: 4, role: "Control", tone: "ice", desc: "Chilling bolts slow the enemy advance." }
};

export const deck = Object.keys(cards);
