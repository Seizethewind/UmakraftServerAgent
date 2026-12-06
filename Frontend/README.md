# Frontend

Web server entry and React interface shell for **LilyAi Router**.

## Responsibilities

- Expose `startWebServer()` via Express on port 3000 with `/api/health`, `/api/discord/*`, `/api/telegram/*`, `/api/tools/*`, `/api/mcp/*`, and `/api/lilyai/*` routes from `LilyAi`, Vite middleware in development, and static `dist/` serving in production (`Webserverstart.ts`).
- Mount the React application root (`main.tsx`), global Tailwind theme (`styles.css`), and workspace shell (`App.tsx`).
