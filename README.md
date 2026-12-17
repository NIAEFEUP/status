# NIFEUP Status — first draft

A rebrand of `status.nifeup.com` built with **SvelteKit**, **Tailwind CSS v4** and **TypeScript**, using the **HetrixTools v3 API** as the data source. The look follows the opencode.ai/status layout (near-black surface, mono headings, 3-hour service bars, incident drawer, FAQ) adapted to NIFEUP's wine palette and logo.

The frontend never talks to HetrixTools directly: a server-side cache/proxy keeps the API key private and keeps API usage low.

> **Demo mode:** without `HETRIX_API_KEY` the page shows sample data and labels it clearly in the hero and footer. All seven services and the current FEUP power-cut announcement are modelled on what `status.nifeup.com` showed when this draft was made. Add a key to switch to real data.

---

## Quick start

Requires **Node.js 22.17+**.

```bash
cd nifeup-status
npm install
npm run dev
```

Open `http://localhost:5173`.

For the production build:

```bash
npm run build
npm start          # loads .env from the project root, serves the adapter-node build on :3000
```

`PORT` and `HOST` are handled by `@sveltejs/adapter-node` (`PORT=3000 HOST=0.0.0.0` by default).

---

## Connect the real HetrixTools data

1. Create an API key in HetrixTools → Account → API: <https://hetrixtools.com/dashboard/account/api/>. Give it read access to uptime monitors, uptime reports, downtimes and status pages.
2. Copy `.env.example` to `.env` and set the key:
   ```dotenv
   HETRIX_API_KEY=your-token-here
   ```
3. **Restrict which monitors can appear** (recommended). Either pin the status page:
   ```dotenv
   HETRIX_STATUS_PAGE_ID=your_32_char_status_page_id
   # or the exact page name:
   # HETRIX_STATUS_PAGE_NAME=NIFEUP Uptime
   ```
   …or use `HETRIX_MONITOR_IDS=id1,id2,...`. If none is set, the server only shows the services configured in `status.config.json`, matched by exact monitor name across the account.

   To find the page ID/name available to your key:
   ```bash
   curl -sS -H "Authorization: Bearer $HETRIX_API_KEY" \
     "https://api.hetrixtools.com/v3/status-pages?per_page=100" | jq '.status_pages[] | {id, name, type, monitors}'
   ```
4. Restart `npm run dev` (or rebuild/restart in production). The `Dados demo` chip disappears once `source` is `hetrix`.

### Mapping services

`status.config.json` drives what is displayed and in which group. Each service's `monitor` is matched against the HetrixTools monitor **name** (exact, case-insensitive) or **ID** (32 characters). The draft uses the monitor names currently on `status.nifeup.com`:

- `Website do NI`
- `neet`
- `TTS - Time Table Selector`
- `Website de Recrutamento do NI`
- `Website da SINF`
- `Website da AEFEUP`
- `Website da TEUP`

For production, switch `monitor` to the monitors' 32-character IDs so renaming a monitor in HetrixTools does not hide it. If a configured monitor is not found, it is omitted from the page and a warning is logged; if the configured status page is not found, the refresh fails loudly instead of exposing other monitors.

Descriptions and links are editable in `status.config.json`. Only `Website do NI` has a URL filled in for now; add the others when you have confirmed them.

---

## Configuration

### `status.config.json`

| Field | Purpose |
| --- | --- |
| `site.name`, `site.url` | Wordmark and home link. |
| `site.locale` | `"pt"` (default) or `"en"`; can be overridden with `SITE_LOCALE`. |
| `site.historyDays` | Bar window, default `7` (allowed `1`–`14`). Bars are 3-hour UTC buckets. |
| `site.refreshSeconds` | Monitor refresh interval, default `60` (minimum `30`). |
| `site.nav[]`, `site.socials` | Header/footer links. `github`, `instagram`, `linkedin`, `x` are recognised in the footer; GitHub also gets the header icon. |
| `groups[]` | Section name, stable `id`, and its services. Each service has `id` (stable, used by the API/bars), `monitor` (Hetrix ID or exact name), localized `name`/`description`, and optional `url`. |
| `hetrix.statusPageId` / `statusPageName` / `monitorIds` | File-level defaults; `.env` values win. |

Text values can be a plain string or `{ "pt": "…", "en": "…" }`.

### Environment

All variables are optional; see `.env.example`.

| Variable | Default | Notes |
| --- | --- | --- |
| `HETRIX_API_KEY` | — | Unset → demo mode. |
| `HETRIX_STATUS_PAGE_ID` / `HETRIX_STATUS_PAGE_NAME` | — | Restrict to monitors on that status page and use its announcement. |
| `HETRIX_MONITOR_IDS` | — | Comma-separated allowlist when not using a status page. |
| `DATA_SOURCE` | auto | Force `hetrix` or `demo`. `hetrix` without a key fails at startup. |
| `SITE_LOCALE` | config / `pt` | `pt` or `en`. |
| `REFRESH_SECONDS` | `60` (min 30) | Upstream monitor refresh. Browsers poll our API every 30 s; they do not cause upstream calls. |
| `HISTORY_TTL_SECONDS` | `max(300, 5 × refresh)` | Reports and downtimes are cached longer than current statuses. |
| `STATUS_CONFIG` | `status.config.json` | Alternative config path. |
| `SNAPSHOT_PATH` | `.cache/status-snapshot.json` | Last good live snapshot; adjust for read-only or ephemeral filesystems. |
| `HETRIX_API_BASE` | `https://api.hetrixtools.com/v3/` | Override for tests/mocks. |
| `HOST`, `PORT` | `0.0.0.0`, `3000` | Used by adapter-node. |

---

## How it works

```
Browser (Svelte 5 runes + Tailwind)
   │  SSR first paint from +page.server.ts
   │  polls GET /api/status every 30 s while visible
   ▼
SvelteKit server
   ├─ /api/status   public JSON view model (CORS *, no-store)
   ├─ /api/health   cache age, stale flag, refresh state, last error class
   └─ src/lib/server
        ├─ hetrix.ts      typed v3 client (Bearer auth, timeout, 1 retry on 429/5xx)
        ├─ transform.ts   pure Hetrix → view model mapping (unit tested)
        ├─ demo.ts        sample data built through the same transform
        ├─ service.ts     cache, detail TTL, stale-while-revalidate, snapshot
        └─ runtime.ts     one runtime per process; validated env via src/env.ts
```

**Upstream call budget (7 monitors, defaults):** warm-up uses 16 calls (status page + monitor list + 7 reports + 7 downtimes). After that, a refresh costs 2 calls per minute (status page/list), and reports/downtimes are refetched at most every 5 minutes. Visitors only hit our server. The first load is warmed by `src/hooks.server.ts`; if no snapshot exists yet, the first request waits for the initial fetch.

**Statuses**

- `operational` — monitor is `up` and every configured location reports `up`.
- `degraded` — monitor is `up` but at least one location is `down`; also used for a 3-hour bucket with some (less than half) downtime.
- `outage` — monitor is `down`; a bucket with at least half downtime, or the current bucket of a currently-down monitor.
- `unknown` — paused/disabled monitors, missing report data, or a stale snapshot. When the snapshot is stale the page masks current statuses to “Sem dados” while keeping history bars.
- Paused/disabled monitors are shown as `Sem dados`; maintenance mode is treated as active/up for current status, and maintenance downtimes appear as separate “Manutenção programada” incidents without colouring uptime bars.

**History bars** are aligned to 3-hour UTC slots. A 7-day window produces 56 or 57 bars depending on where “now” falls inside a slot, so the full window is always covered. Phones show the most recent 24 bars (3 days) and label the range accordingly. Bars with overlapping non-maintenance downtimes are clickable and open the incident drawer; if the downtimes call fails, bars fall back to daily uptime percentages from the report.

**Incidents** are built from `/uptime-monitors/{id}/downtimes` (`start_after` = history window). Downtimes that begin within 2 minutes of each other (and share the maintenance flag) become one incident; each affected service keeps its own start/end/duration. HetrixTools does not expose incident notes, so the drawer's timeline is generated from those timestamps (detected → resolved at each distinct end time) and says so.

**Announcements** come from the scoped status page's `announcement_type/title/body` and appear above the services. Ongoing incidents appear there as cards with a link to the drawer.

**Snapshot & failures:** a good live snapshot is written atomically to `SNAPSHOT_PATH` (config fingerprinted, so config edits invalidate it). If upstream fails but a snapshot exists, the old snapshot keeps being served; after `max(180 s, 3 × refresh)` it is marked stale and `/api/health` reports the error class. With no snapshot at all the page and `/api/status` show a recoverable error state and retry.

Run on a single Node process for the draft. Multiple replicas would each keep their own in-memory cache and make their own HetrixTools calls; move the snapshot/detail cache to Redis or similar before scaling out.

---

## Scripts

```bash
npm run dev        # Vite dev server (HMR, loads .env)
npm run build      # SvelteKit production build (adapter-node → build/)
npm start          # run build with .env loaded (scripts/start.js)
npm run preview    # preview the client build with Vite
npm run check      # svelte-kit sync + svelte-check (TypeScript + Svelte)
npm test           # Vitest: transform, demo, config, Hetrix client, cache
npm run test:watch
```

Current verification: `svelte-check` clean, **20 Vitest tests passing**, production build succeeds.

---

## Deploying

1. `npm ci && npm run build` on the server or in CI.
2. Provide env vars (or a `.env` next to the project root) and a writable `SNAPSHOT_PATH` if you want restart resilience.
3. Run `npm start` under systemd/PM2/your process manager. The app listens on `HOST:PORT`.
4. Put Caddy/nginx in front for TLS and point `status.nifeup.com` at it when ready. No DNS, Cloudflare, or HetrixTools settings were changed by this draft.

The page is designed to be served from the domain root (it calls `/api/status`). If you need a subpath, add SvelteKit's `paths.base` and update that fetch path.

Headers: SvelteKit emits a nonce-based CSP from `vite.config.ts`; `src/hooks.server.ts` adds `nosniff`, `Referrer-Policy` and `Permissions-Policy`. Fonts are self-hosted (`static/assets/fonts`, Geist Mono + Inter under the SIL OFL, licence files included) and no third-party scripts or images are loaded.

---

## Draft limitations / next steps

- **No API key is included**, so the default run is demo mode. Real responses may reveal field quirks or rate limits worth revisiting once connected.
- The service grouping, descriptions, and non-NIFEUP URLs are reasonable placeholders; review them in `status.config.json`.
- Incidents are automatic only: there is no admin UI, manual incident editing, or subscriber notifications yet. A real incident-notes feature would need its own datastore (or the HetrixTools status page announcement fields only).
- Component expansion shows the per-location current status and response time from the monitor payload; there is no per-location history because the report endpoint only exposes daily uptime and hourly response metrics, not hourly uptime.
- When a configured monitor is missing from the status page allowlist it is silently omitted from the UI (a server warning is logged); the API response's `meta.monitorsMissing` lists it for monitoring.
- Incident grouping across services is based on start time, not a shared upstream event ID, because HetrixTools does not provide one.
- English is configured and testable with `SITE_LOCALE=en`, but the NIFEUP nav/FAQ should get a quick native-speaker pass before launch.
- Accessibility and interaction checks were done with keyboard/pointer scripts in headless Chrome; do a manual pass with VoiceOver/NVDA and on real phones before shipping.

Design inspiration: the information architecture and interaction patterns follow the public opencode.ai/status page as requested. No OpenCode code, fonts, or brand assets are bundled here; brand mark and name are NIFEUP's.
