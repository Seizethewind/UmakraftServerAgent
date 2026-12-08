# Deployment Guide (Render + Cloudflare)

## 1. Render Backend (Node Runtime)

Deploy either via **Blueprint (`render.yaml`)** or as a **Node Web Service**:

- **Build Command**: `npm install --include=dev && npm run build:render`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`
- **Bulk Environment Import**: Paste `.env.render.example` into Render **Environment -> Add from .env** and fill your values.

## 2. Cloudflare Worker (Static UI + `/api/*` Proxy + 5-Min Keep-Alive)

Everything on Cloudflare now deploys as **one unified Worker** using `wrangler.toml`:

- **Build Command**: `npm run build:cloudflare` (or `bun run build`)
- **Deploy Command**: `npx wrangler deploy` (already Cloudflare Workers Builds default!)
- **Environment Variable**: In Worker **Settings -> Variables & Secrets**, add only:
  ```env
  RENDER_BACKEND_URL=https://your-app.onrender.com
  ```

This single Cloudflare Worker serves `dist/`, proxies `/api/*` to Render, and runs the `*/5 * * * *` cron trigger pinging `/api/health` to keep Render awake.
