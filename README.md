# TWILL

TWILL is an original 3D board game about tension and threading. Two to six players
walk three pieces each around a single 36-cell ring, then turn into a private
three-cell finish lane. Along the way they bank **THREAD** — the game's only
resource — and spend it to dash, shield, or drag a rival backwards.

It is **not** a Ludo re-implementation: the board is a single closed thread with a
shared ring, per-player lanes, and a thread economy that changes how the race is
played.

- **Players:** 2–6, three pieces each
- **Colours:** Crimson, Ocean, Emerald, Amber, Violet, Rose — one per seat
- **Coins:** every seat owns a coin with its own face mark, shown on the board,
  in the lobby, in the seat list, and in the match report
- **Match length:** roughly 5–10 minutes
- **Platform:** browser, desktop-first 3D board

---

## Quick start

```bash
cd twill
npm install
npm run dev
```

Then open <http://127.0.0.1:5173>. The client dev server proxies `/api` and
`/socket.io` to the game server on `127.0.0.1:3001`, so one URL is enough.

Requirements: Node.js 20+ (developed and verified on Node 24.19) and npm 10+.
There is no database to install and no account to create — you play as a guest.

For a production-style run:

```bash
npm run build     # type-checks and bundles the client into client/dist
npm start         # server serves the API, sockets, and client/dist on :3001
```

---

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the server (`tsx`) and the Vite client together |
| `npm run dev:server` | Server only, on `127.0.0.1:3001` |
| `npm run dev:client` | Vite client only, on `127.0.0.1:5173` |
| `npm test` | Rules-engine test suite (Vitest) |
| `npm run typecheck` | `tsc --noEmit` for engine, server, and client |
| `npm run build` | Type-check + production client bundle |
| `npm start` | Serve the built client and API from the server |

### Keep it running in the background (Windows)

`npm start` dies with the terminal that launched it. To run the game as an
always-on service instead — server on `127.0.0.1:3101` plus a public tunnel,
restarted automatically if either half stops — install it once:

```bash
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-service.ps1
```

That registers the **TWILL Game Server** task (starts at every Windows logon,
checks itself every minute, no administrator rights needed), starts it now, and
prints the public link. The tunnel is pinned to HTTP/2 over IPv4, because this
machine's network drops outbound QUIC/UDP and IPv6 constantly and every drop
kicked the players out.

| File | Purpose |
| --- | --- |
| `scripts/twill-service.mjs` | Supervisor: runs the server and the tunnel, restarts them |
| `scripts/start-twill.ps1` | Hidden launcher used by the task, safe to run by hand |
| `scripts/install-service.ps1` | Registers the logon task and starts it |
| `scripts/uninstall-service.ps1` | Removes the task and stops everything |

Runtime files live in `twill/.runtime` (git-ignored): `public-url.txt` holds the
current public link, `twill-service.log` holds everything both processes print,
and `cloudflared.exe` is downloaded there on first use.

Note: Cloudflare's account-less quick tunnels get a **new URL** each time the
tunnel process starts (that is, after a reboot — not when you close an editor or
terminal). `public-url.txt` and the log always show the current one.

---

## Modes

- **Quick Play** — joins a matchmaking queue; the first two players waiting are
  paired into a room and the match starts automatically.
- **Private Room** — the host creates a room with a six-character code and a
  shareable `/room/:code` link. Everyone marks ready; the host starts.
- **Play with AI** — a private table that starts immediately with 1–5 bots at
  Beginner, Normal, Advanced, or Expert difficulty.
- **Local Match** — hot-seat play on one device (up to three humans and enough
  bots to reach six seats). Runs the same rules engine entirely in the browser,
  so it works even when the server is unreachable.

---

## Rules

### The board

- One closed ring of **36 cells**. All pieces share the ring.
- Players enter at their own start cell: **0, 6, 12, 18, 24, 30**.
- After the ring, each player has a **3-cell private lane**; the last step is the
  finish.
- Progress is tracked as `-1` (territory) → `0..35` (ring) → `36..38` (lane) →
  `39` (home).

### Cells

| Cell type | Cells | Effect |
| --- | --- | --- |
| Sanctuary | every third cell: 0, 3, 6 … 33 | No capture can happen on these cells |
| Thread | 2, 8, 14, 20, 26, 32 | Landing here grants +1 THREAD |
| Slipstream | 4, 10, 16, 22, 28, 34 | Landing here carries the piece one extra cell |

Each six-cell segment belongs to one seat: start (sanctuary), thread, sanctuary,
slipstream, and two plain cells.

### A turn

1. Roll a d6.
2. **5 or 6** launches a piece from territory onto your start cell.
3. A legal move must land on progress `<= 39`; the finish needs the **exact**
   roll, otherwise the piece cannot enter the lane.
4. A **six** grants +1 THREAD and an extra roll after your move.
5. Three sixes in a row **burns the turn**.
6. Landing on a rival piece on an unsafe cell **captures** it — the rival piece
   returns to its territory and the capturer gains +1 THREAD.
7. Landing on a thread cell grants +1 THREAD. Shields and sanctuaries prevent
   capture.

### THREAD

You hold at most **3** THREADS. You gain one by rolling a six, capturing, or
landing on a thread cell. One ability per turn, and only on your own turn.

| Ability | Cost | Effect |
| --- | --- | --- |
| THREAD DASH | 1 | +2 steps on the pending move (cannot be used to launch) |
| THREAD SHIELD | 1 | One of your pieces cannot be captured until your next turn |
| THREAD SHIFT | 1 | Pull a rival piece on the ring back 3 cells |

### Winning

The first player to bring **all three pieces home** wins. If a player disconnects
mid-match their seat is preserved (marked disconnected) rather than deleted.

### The table and the match report

Entering a match takes over the whole window: the site header, footer, and
navigation are gone, the board fills the screen, and a **Full screen** button asks
the browser for real fullscreen. The only chrome left is the table bar (room,
turn, current seat) and the side panel (die, THREADS, seats, log).

When the match ends, a **match report** covers the table with:

- the winner and the turn count, total rolls, and total cuts,
- final standings, ranked by pieces home and then distance travelled,
- per seat: rolls, sixes, moves, cuts made, pieces cut back, THREADS earned and
  spent, and how many dash / shield / shift abilities were spent.

These totals are accumulated inside the rules engine (`GameState.stats`), so the
same report is available to the server, the browser, and the tests.

---

## Architecture

Three npm workspaces, one source of truth for the rules.

```
twill/
├── engine/          framework-free rules engine (TypeScript, no DOM, no server)
│   ├── src/board.ts     board geometry and cell sets
│   ├── src/game.ts      moves, dice, captures, abilities, victory
│   ├── src/ai.ts        bot move/ability choice per difficulty
│   ├── src/rng.ts       seeded PRNG (mulberry32)
│   └── test/            Vitest suite for the rules
├── server/          authoritative multiplayer server
│   ├── src/index.ts     Fastify + Socket.IO, sessions, matchmaking, static client
│   ├── src/rooms.ts     room lifecycle, turn validation, bot scheduling
│   ├── src/session.ts   guest sessions and room codes
│   └── prisma/schema.prisma   persistence groundwork (not wired in)
└── client/          React + Vite + React Three Fiber front end
    ├── src/components/  Board3D, GameTable, Coin, Dice, Shell
    ├── src/screens/     Home, Play, Lobby, GameRoom, LocalGame, Settings, HowToPlay
    └── src/lib/         socket context, session, SFX, local-game hook
```

### Rules engine

The engine is a pure TypeScript module with no React, no Three.js, and no I/O:

- State is plain JSON (`GameState`), so it can be snapshotted and sent over the
  wire unchanged.
- Every mutation clones the state and returns a new one; the input is never
  modified.
- Randomness is injected (`rollDice(state, rng)`), which keeps games
  deterministic and testable, and lets the server own the die.
- Illegal actions throw a `GameError` with a player-readable message.

The client imports the same engine for the local/hot-seat mode, so the rules
cannot drift between offline and online play.

### Server authority

The server owns sessions, rooms, and dice. Clients send intents
(`game:roll`, `game:move`, `game:ability`) and receive full room snapshots
(`room:update`); they never send a resulting board state. The server checks:

- that the socket has a valid session,
- that it is that player's turn (`Wait for your turn`),
- that the move or ability is legal for the pending die and board,
- that only the host starts, adds bots, or removes bots.

Other safeguards:

- A token-bucket rate limit per socket (12 events per 1.5 s) rejects floods.
- Room codes come from an unambiguous 32-character alphabet (`2-9A-HJ-NP-Z`,
  no `0/O/1/I`), six characters long, retried on collision.
- CORS is configurable; the default is permissive for local development.
- Sessions are random 24-byte tokens; guest names are trimmed and length-capped.

### Multiplayer events

Client → server: `room:create`, `room:join`, `room:leave`, `room:ready`,
`room:start`, `room:addBot`, `room:removeBot`, `match:join`, `match:leave`,
`game:roll`, `game:move`, `game:ability`, `game:summary`.

Server → client: `session:ready`, `session:invalid`, `room:update`,
`match:queued`, `match:left`, `game:error`, `game:summary`.

### Bots

Bots are driven on the server on an 800 ms timer, and in the browser for local
matches. They use the same engine API as humans: they may spend THREADS, choose a
move scored by progress, captures, sanctuaries, and thread cells, and pick
abilities based on threat. Beginner bots move randomly; Normal and Advanced add
noise; Expert is deterministic and will dash to finish.

---

## Configuration

Server environment variables (all optional — safe defaults are in
`server/src/index.ts`; see `server/.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | HTTP/Socket.IO port |
| `HOST` | `127.0.0.1` | Bind address |
| `CORS_ORIGIN` | `*` | Allowed origins, comma-separated |

The client has no build-time secrets. In development it talks to the same origin
and Vite proxies to the server (`client/vite.config.ts`).

---

## Deploying a permanent link

The server serves the built client itself, so a single Node web service on one
port is all that is required. `render.yaml` is a Render Blueprint for exactly
that (free plan, WebSocket support, no card needed).

Steps, once the repository is on GitHub:

1. Render dashboard → **New +** → **Blueprint**.
2. Pick the repository. Render reads `render.yaml`.
3. **Apply** (accept the free `twill` service).
4. Wait for the first build; the URL appears on the service page.

The Blueprint sets `HOST=0.0.0.0` (Render injects `PORT`), builds with
`npm ci --include=dev && npm run build`, and starts with `npm start`. Any other
Node host (Railway, Fly, Koyeb, a VPS) uses the same two commands plus
`HOST=0.0.0.0`.

Things to know about free hosting:

- Free instances sleep after inactivity; the first visit afterwards takes ~30–60 s
  to wake up, then play is normal.
- Rooms live in process memory, so a restart, redeploy, or sleep wipes open rooms
  and guest sessions. The client mints a new guest session automatically.
- Keep exactly **one** instance. Two instances would hold separate room lists, so
  players could fail to find each other.
- WebSockets must be enabled (Render supports them by default); the game cannot
  run on static-only hosting.

## Data and persistence

Matches and guest sessions live **in process memory only**. Restarting the server
clears rooms and invalidates session tokens; the client detects this and mints a
new guest session automatically.

`server/prisma/schema.prisma` contains a starting `User` / `Match` /
`MatchPlayer` schema for PostgreSQL, but **it is not wired into the runtime** —
there is no Prisma client, no migration, and no `DATABASE_URL` requirement. To add
persistence you would generate the client, run a migration, and write match
results from `server/src/rooms.ts` when a game finishes.

There are no accounts and no Google sign-in. You play as a guest with a random
name you can change in Settings.

---

## Testing

```bash
npm test           # engine suite
npm run typecheck  # engine + server + client
npm run build      # client bundle
```

The engine suite covers: game creation and input validation, launch rules,
exact-roll finishing, overshoot rejection, captures, sanctuaries, thread cells,
slipstreams, all three abilities, inability to spend THREADS you do not have,
victory detection, seeded determinism, and a deterministic bot-vs-bot match
played to a winner.

**Verified in this build**

- `npm test` — 22 engine tests pass, including six-seat seating and the
  36-cell board geometry.
- `npm run typecheck` — engine, server, and client all pass with no errors.
- `npm run build` — production client bundle builds (669 modules).
- Six-seat rules: a headless six-player bot match played to a winner (205 turns),
  with stats that reconcile (cuts equal pieces lost, ability counts equal THREADS
  spent).
- Server smoke test with two real Socket.IO clients: guest sessions, signed-out
  sockets rejected, private room creation, joining by lowercase code, readiness,
  host start, off-turn roll rejected by the server, and a full match played
  through 60 rolls / 55 moves to a winner with `game:summary` correct.
- Solo path: a room with two Expert bots starts immediately, the human rolls, bots
  answer on their own turns, and THREADS accumulate.
- `curl /api/health` returns OK.
- In a browser: the home, play, and local-setup screens render, a guest session is
  minted and the socket connects, the local match starts, the 3D board mounts
  (WebGL canvas), and rolling the die updates the phase, HUD, and log.
- Six-seat local match at 1280 px: the whole board fits the canvas, the six start
  segments and six coins render, the seat list shows six coins, and the site
  header/footer are absent while playing.
- The match report overlay was rendered with six seats and the full stats grid
  (checked with a temporary preview flag, since removed).

**Not verified**

- Google/OAuth sign-in — not implemented.
- Database persistence — not implemented.
- Clicking pieces on the 3D board to move them, ability targeting, sound
  effects, and mobile-width layouts were not exercised.
- Matchmaking with real queued browsers, reconnection after a network drop, and
  rooms with 3–6 human players in one room.
- The browser fullscreen request itself (the button is wired, but headless checks
  cannot grant fullscreen).

---

## Known limitations

- Everything is in-memory: a server restart ends all matches.
- Quick Play pairs the first two players only; it does not support 3–6 player
  queueing.
- Disconnected players in a started match keep their seat, so a match can stall
  if they never return — there is no turn timer or auto-skip.
- Bots are server-timed only while a human is connected to receive updates.
- Six seats share a 36-cell ring, so matches run longer than the four-seat board
  did (a six-bot test match took 205 turns).

---

## Credits

Built with React, Vite, TypeScript, Three.js, React Three Fiber, Drei, Tailwind
CSS, Fastify, Socket.IO, and Vitest. Sound effects are synthesised at runtime with
the Web Audio API — the project ships no audio binaries.
