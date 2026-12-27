# Jishnu's Kingdom

An original real-time fantasy lane battler built with Phaser 3, Node.js, and Socket.IO.

## Run locally

1. Install Node.js 20 or newer.
2. From this folder, run `npm install`.
3. Run `npm run dev`.
4. Open the Vite URL printed in the terminal (normally `http://localhost:5173`).

For a production build, run `npm run build`, then `npm start` and open `http://localhost:3000`.

## Play

- **Play vs Computer** starts a match against the server-controlled Hollow Knight.
- **Find a Rival** queues for another connected player and automatically starts a computer match after eight seconds if nobody joins.
- Open the game in a second browser or device to pair with another player immediately.
- Select a troop card and click or drag it to a valid point on your half of the arena.
- Manage elixir, defend both bridges, and destroy the opposing King Tower before the three-minute timer ends.
- Cards rotate through an eight-card deck. Elixir regenerates faster during the last minute.

Battle simulation, elixir, card rotation, tower attacks, and deployment validation run on the Node server. Profile experience, trophies, gold, and settings are saved in the browser's local storage.

Run the focused server gameplay checks with `npm test`.
