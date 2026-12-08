# Deployment Guide (Render + Cloudflare)

## 1. Render Backend (Node Runtime)

Deploy either directly via **Blueprint (`render.yaml`)** or as a **Node Web Service**:

- **Build Command**: `npm install --include=dev && npm run build:render`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`
- **Bulk Environment Import**: Open Render **Environment -> Add from .env** and paste `.env.render.example`, then fill your values (or use `render.yaml` Blueprint where defaults and `LILYAI_CRYPTO_KEY` / `TELEGRAM_WEBHOOK_SECRET` are auto-generated).

## 2. Cloudflare Pages (Frontend + `/api/*` Proxy)

- **Build Command**: `npm run build:cloudflare`
- **Build Output Directory**: `dist`
- **Bulk Environment Import**: In Cloudflare Pages **Settings -> Environment Variables**, bulk-import `.env.cloudflare.example` and set `RENDER_BACKEND_URL` to your live `https://...onrender.com` URL.
- **CLI Deploy**: `npm run deploy:cloudflare`

## 3. Cloudflare Keep-Alive Worker (5-Minute Ping)

Keeps the Render service awake automatically via cron (`*/5 * * * *`) against `/api/health`:

1. Deploy the worker: `npm run deploy:keepalive`
2. Set `RENDER_BACKEND_URL` on the `umakraft-keepalive` Worker (Dashboard **Variables & Secrets** or `npx wrangler secret put RENDER_BACKEND_URL --config wrangler.keepalive.toml`).
3. Visit the Worker URL anytime to verify live `/api/health` reachability and latency.
