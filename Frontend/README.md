# Frontend

Web server entry and icon-first dark slate React control surface for **Umakraft Server** (**LilyAi Router**).

## Responsibilities

- Expose `startWebServer()` via Express on port 3000 (`Webserverstart.ts`) backed by `deploymentRuntime.ts` (`trust proxy`, allowlisted CORS, Telegram webhook/polling startup, graceful shutdown, and `/api/*` 404 guards), Vite middleware in development, and static `dist/` serving in production (also compatible with Cloudflare Pages `functions/api/*` edge proxying).
- Render a brief live boot splash (`components/BootSplash.tsx`) followed by the **Umakraft Server** app-icon launcher (`components/LauncherHome.tsx`) with bottom **LilyAi** monitor trigger and top-left Gear navigation menu (`components/TopGearBar.tsx`) backed by `hooks/useSystemProbe.ts`, `hooks/buildSystemTiles.ts`, and `components/AppIcons.tsx`.
- Provide dedicated sub-views for **Live Monitor** (`components/LiveMonitorView.tsx`, `components/MonitorSummaryCard.tsx`, `components/MonitorUsageChart.tsx`, `hooks/useLiveMonitor.ts`), **WebChat** (`components/ConversationConsole.tsx`, `components/TurnMessageItem.tsx`, `hooks/useConversationSession.ts`), **Config / Configured Systems** (`components/ConfiguredSystemsView.tsx`, `components/DialogueInspector.tsx`), and icon-first **Settings** (`components/SettingsView.tsx`, `components/NeonDbPanel.tsx`, `components/BackupPanel.tsx`, `components/HybridSearchPanel.tsx`, `components/HealthTilePanel.tsx`, `hooks/usePersistenceConsole.ts`).
