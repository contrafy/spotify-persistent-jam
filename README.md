# Persistent Jam

A self-hosted Spotify queue controller that lets a small group share a persistent, Jam-like queue — using only the official Spotify Web API.

## What it is

- Multiple users sign in with Spotify and join the same shared queue
- Anyone (or just the host, depending on policy) can search and add tracks
- One **host account** with Spotify Premium drives actual playback via Spotify Connect
- The queue survives server restarts and page reloads
- A background reconciler keeps the local queue in sync with Spotify

This is **not** a Spotify Jam session. It uses official Spotify Web API endpoints only.

---

## Requirements

- [Bun](https://bun.sh) >= 1.1
- A Spotify Developer app (free to create)
- One Spotify **Premium** account to act as the playback host

---

## Spotify App Setup

1. Go to [https://developer.spotify.com/dashboard](https://developer.spotify.com/dashboard)
2. Create a new app
3. Set the Redirect URI to: `http://localhost:4320/auth/spotify/callback`
4. Copy the **Client ID** and **Client Secret**

---

## Local Development

### 1. Clone and install

```bash
git clone https://github.com/contrafy/spotify-persistent-jam.git
cd spotify-persistent-jam
bun install
```

### 2. Configure environment

```bash
cp .env.example apps/api/.env
```

Edit `apps/api/.env` and fill in:

```
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret
SESSION_SECRET=<run: openssl rand -hex 32>
TOKEN_ENCRYPTION_SECRET=<at least 32 chars, any string>
```

### 3. Initialize the database

```bash
bun db:migrate
```

This creates the SQLite database at `data/app.db` and sets up all tables.

### 4. Start dev servers

```bash
bun dev
```

This starts both:
- API backend at `http://localhost:4320`
- Web frontend at `http://localhost:4310`

Open `http://localhost:4310` in your browser.

---

## First-Time Setup (in the UI)

1. Sign in with your Spotify account
2. Go to **Settings**
3. Under **Accounts**, click **Set as Host** for the Premium account
4. Click **Refresh devices** and select the Spotify device to play on
5. Back on the main page, hit **Play** — the reconciler will start managing the queue

---

## Available Commands

| Command | Description |
|---|---|
| `bun install` | Install all dependencies |
| `bun dev` | Start both API and web in dev mode |
| `bun db:migrate` | Run DB migrations (creates schema) |
| `bun db:seed` | Seed default tenant (auto-runs on first start) |
| `bun test` | Run tests |
| `bun typecheck` | Type-check all packages |
| `bun lint` | Run TypeScript type checker |

---

## Architecture

```
spotify-persistent-jam/
  apps/
    web/          # React + Vite + TypeScript frontend (port 4310)
    api/          # Bun + Hono backend (port 4320)
    host-agent/   # Optional local agent (port 4330)
  packages/
    shared/       # Zod schemas + shared TypeScript types
  data/           # SQLite database (gitignored)
  .env.example
```

### Key design decisions

- **The backend owns all Spotify tokens.** The frontend never talks to Spotify directly.
- **The app queue is canonical.** Spotify's queue is treated as a short-ahead output buffer (1–3 tracks).
- **Tokens are encrypted at rest** using AES-256-GCM with a key derived from `TOKEN_ENCRYPTION_SECRET`.
- **Sessions** use HTTP-only cookies with 7-day TTL.
- **The reconciler** runs every 5 seconds and ensures the Spotify player matches the desired state.

### Reconciler behavior

Every 5 seconds (configurable via `RECONCILER_INTERVAL_MS`):
1. Checks that a host account and preferred device are configured
2. Fetches the current Spotify playback state
3. Syncs which local queue item is currently playing
4. If the buffer has room, enqueues the next 1–3 tracks to Spotify
5. Handles 401 (token refresh), 429 (rate limit backoff), 403 (no Premium), 404 (no device)

---

## Optional: Host Agent

`apps/host-agent` is a small optional service you can run on the always-on local machine (e.g., the machine connected to speakers).

```bash
bun run --cwd apps/host-agent dev
```

It exposes:
- `GET /health` — health check
- `GET /info` — hostname and platform info
- `POST /open-spotify` — attempt to open Spotify on the local machine

The main backend works without this agent.

---

## Known Limitations

- **This is not a real Spotify Jam session.** It does not use Spotify's private Jam APIs.
- **Spotify Premium is required** on the host account for playback control (`play`, `pause`, `skip`, `addToQueue`).
- **One active host device** drives playback. Multi-room audio (e.g., speaker groups, AirPlay groups) must be configured outside this app at the OS/device level.
- **Spotify's queue is not fully introspectable.** The app maintains its own canonical queue and uses Spotify's queue as a forward buffer. If users manually skip or add tracks in the Spotify app, the local queue may fall out of sync until the next reconciler cycle.
- **If the Spotify device is asleep or offline**, the backend cannot wake it without a local host agent running on the same machine.
- **Token refresh** happens automatically, but if a refresh token is revoked (e.g., Spotify app deauthorized), the user must re-authenticate.
- **Single tenant only** in the current seed. The schema supports multiple tenants; add your own seeding logic to support them.

---

## Security Notes

- All Spotify tokens are encrypted at rest (AES-256-GCM). Never commit your `.env` file.
- Session cookies are `HttpOnly`, `SameSite=Lax`. Set `APP_BASE_URL` to an `https://` URL in production to enable `Secure`.
- CORS is restricted to `WEB_BASE_URL`. Change both if deploying to a different port or host.
- Mutating endpoints require a valid session cookie. No CSRF token is used; SameSite=Lax + JSON Content-Type checks provide equivalent protection for a local-only deployment.
