import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "socket.io";
import { createGame, deploy, publicState, tickGame } from "./game.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, { cors: { origin: true } });
const PORT = Number(process.env.PORT) || 3000;
const games = new Map();
const playerGames = new Map();
let waitingPlayer = null;

app.get("/health", (_req, res) => res.json({ ok: true, games: games.size }));
const distPath = path.resolve(here, "../dist");
if (existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get("*", (_req, res) => res.sendFile(path.join(distPath, "index.html")));
}

function broadcast(game) {
  io.to(game.id).emit("game:state", publicState(game));
}

function finishGame(game) {
  broadcast(game);
  for (const player of Object.values(game.players)) {
    if (playerGames.get(player.id) === game.id) playerGames.delete(player.id);
    io.sockets.sockets.get(player.id)?.leave(game.id);
  }
  setTimeout(() => {
    if (games.get(game.id) === game) games.delete(game.id);
  }, 120000).unref();
}

function beginGame(blueId, redId, bot = false) {
  const id = randomUUID();
  const game = createGame(id, blueId, redId, bot);
  games.set(id, game);
  playerGames.set(blueId, id);
  if (!bot) playerGames.set(redId, id);
  io.sockets.sockets.get(blueId)?.join(id);
  if (!bot) io.sockets.sockets.get(redId)?.join(id);
  io.sockets.sockets.get(blueId)?.emit("match:started", { gameId: id, side: "blue", mode: bot ? "training" : "multiplayer", opponent: bot ? "The Hollow Knight" : "Rival" });
  if (!bot) io.sockets.sockets.get(redId)?.emit("match:started", { gameId: id, side: "red", mode: "multiplayer", opponent: "Wayfarer" });
  broadcast(game);
}

io.on("connection", socket => {
  socket.on("match:join", ({ mode } = {}) => {
    if (playerGames.has(socket.id)) return;
    if (waitingPlayer?.id === socket.id) waitingPlayer = null;
    if (mode === "training") {
      beginGame(socket.id, `bot-${randomUUID()}`, true);
      return;
    }
    if (mode !== "multiplayer") {
      socket.emit("match:error", "Choose a valid battle mode.");
      return;
    }
    if (waitingPlayer && waitingPlayer.id !== socket.id) {
      const opponent = waitingPlayer;
      waitingPlayer = null;
      clearTimeout(opponent.fallbackTimer);
      beginGame(opponent.id, socket.id, false);
    } else {
      const queuedPlayer = { id: socket.id };
      queuedPlayer.fallbackTimer = setTimeout(() => {
        if (waitingPlayer !== queuedPlayer || playerGames.has(socket.id)) return;
        waitingPlayer = null;
        beginGame(socket.id, `bot-${randomUUID()}`, true);
      }, 8000);
      waitingPlayer = queuedPlayer;
      socket.emit("match:waiting");
    }
  });

  socket.on("match:cancel", () => {
    if (waitingPlayer?.id === socket.id) {
      clearTimeout(waitingPlayer.fallbackTimer);
      waitingPlayer = null;
    }
    socket.emit("match:cancelled");
  });

  socket.on("match:leave", () => {
    if (waitingPlayer?.id === socket.id) {
      clearTimeout(waitingPlayer.fallbackTimer);
      waitingPlayer = null;
    }
    const gameId = playerGames.get(socket.id);
    const game = games.get(gameId);
    if (game?.status === "playing") {
      const side = game.players.blue.id === socket.id ? "blue" : "red";
      game.status = "ended";
      game.winner = side === "blue" ? "red" : "blue";
      finishGame(game);
    }
    if (gameId && game?.status !== "ended") socket.leave(gameId);
    playerGames.delete(socket.id);
  });

  socket.on("troop:deploy", payload => {
    const gameId = playerGames.get(socket.id);
    const game = games.get(gameId);
    if (!game || !payload || typeof payload.cardId !== "string") return socket.emit("game:error", "Battle not found.");
    const side = game.players.blue.id === socket.id ? "blue" : game.players.red.id === socket.id ? "red" : null;
    if (!side) return socket.emit("game:error", "You are not a player in this battle.");
    const result = deploy(game, side, payload.cardId, Number(payload.x), Number(payload.y));
    if (!result.ok) return socket.emit("game:error", result.reason);
    broadcast(game);
  });

  socket.on("disconnect", () => {
    if (waitingPlayer?.id === socket.id) {
      clearTimeout(waitingPlayer.fallbackTimer);
      waitingPlayer = null;
    }
    const gameId = playerGames.get(socket.id);
    if (!gameId) return;
    const game = games.get(gameId);
    if (game?.status === "playing") {
      const side = game.players.blue.id === socket.id ? "blue" : "red";
      game.status = "ended";
      game.winner = side === "blue" ? "red" : "blue";
      finishGame(game);
    }
    playerGames.delete(socket.id);
  });
});

setInterval(() => {
  for (const game of games.values()) {
    if (game.status !== "playing") continue;
    tickGame(game, 0.1);
    if (game.status === "ended") finishGame(game);
    else broadcast(game);
  }
}, 100);

httpServer.listen(PORT, "0.0.0.0", () => console.log(`Jishnu's Kingdom server listening on http://localhost:${PORT}`));
