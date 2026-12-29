# INVERT // ZERO

INVERT // ZERO is a 3D parkour game for the browser. Press `E` to flip gravity and `Shift` to dash. Race against the clock in Speedrun or see how high you can go in Endless Climb.

The game is built with TypeScript, Three.js, and Vite and hosted on Cloudflare Workers.

## Features

- **Speedrun** — Race through five sectors, track your splits, and compete against a ghost of your best run.
- **Endless Climb** — Climb procedurally generated courses and share seeds with other players.
- **Daily Climb** — Take on a new course each day based on your local date.
- **Breach** — Fight through ten sectors or play in endless mode.
- **Audio** — Listen to synth radio or local audio files alongside in-game sound effects.

## Local setup

You'll need Node.js with npm and a desktop browser that supports WebGL 2.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/) and click **PLAY**.

| Command | Purpose |
| --- | --- |
| `npm run build` | Check types and create a production build in `dist/` |
| `npm run lint` | Check code and imports |
| `npm test` | Run tests with Vitest |
| `npm run smoke` | Test the game, scenes, and radio in Chrome, Chromium, or Edge after building |

## Environment variables

Both variables are optional. To set them locally, copy [`.env.example`](.env.example) to `.env.local`, edit the values, and restart Vite.

- `VITE_SPOTIFY_CLIENT_ID` sets the public client ID for the standalone Spotify player at `/spotify.html`. The player opens in a separate tab. The game works without Spotify.
- `VITE_COMMIT_SHA` appends up to 12 characters of the commit hash to the build ID in error reports.

**Never put secrets or tokens in `VITE_*` variables.** Their values are visible in the browser.

## Deploying to Cloudflare Workers

Run `npm run build` and serve the contents of `dist/` as static assets at the site root.

To enable Spotify sign-in, set `VITE_SPOTIFY_CLIENT_ID` in the build environment before building. In the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), register the following redirect URIs for the standalone player app, without a trailing slash. Replace `<your-domain>` with your production hostname.

- Local development — `http://127.0.0.1:5173/callback`
- Production — `https://<your-domain>/callback`

For requests to `/callback`, serve `/index.html` internally with HTTP 200. Preserve the path and query parameters in the browser. Keep `/spotify.html` as a separate page.
