# LilyAi Assistant Core — Architecture Reference

This document captures the **AI Assistant Framework** blueprint and maps its concepts directly onto our TypeScript codebase so future features (`Behavior`, multi-profile `Personality`, optional `ModelRouter`, `Learning`, and external knowledge like `LilyAiNotes`) stay modular and model-agnostic.

---

## 1. Core Philosophy

- **Prompt vs. Framework vs. Execution Engine**:
  - A *prompt* tells a model how to sound.
  - An *assistant framework* (`LilyAi/`) defines how identity, memory, permissions, behavior, topics, tasks, and responses work in code.
  - An *execution engine* (`Tools/`, `Mcp/`, `Discord/`, `Telegram/`) performs real actions safely.
- **Standalone Assistant Runtime**: Rather than putting everything inside one giant system prompt, `LilyAi/` runs as an assistant runtime that owns state, security, tools, and channel adapters—and can plug in an optional LLM router later without rewriting the core.

---

## 2. Pillar Mapping (Reference Blueprint -> Current Codebase)

| Reference Pillar | Current `LilyAi/` & Repo Modules | Future Extension Path |
|---|---|---|
| **Assistant Runtime & Context** | `AgentCore/`, `Context/`, `orchestrator.ts` | Lifecycle hooks (`onBoot`, `onShutdown`, `onError`) |
| **Identity & Personality Profiles** | `Personality/`, `Prompts/`, `Response/` | Persistent multi-profile configs (e.g. `lily`, `researcher`, `operator`) loaded from JSON/YAML |
| **Behavior Engine** | `AgentCore/` + `Router/` deterministic rules | Dedicated `Behavior/` policy module (`shouldAsk`, `shouldConfirm` before writes, uncertainty rules) |
| **Memory (Short-Term & Long-Term)** | `Memory/` (`memoryStore.ts`, `jsonPersistence.ts`) | Episodic summaries + semantic retrieval |
| **Knowledge / External Notes** | `Memory/` facts + `Tools/webResearch.ts` | Pluggable `Knowledge/` provider (e.g. `LilyAiNotes` or MCP knowledge server) |
| **Tool Manager & Integrations** | `Tools/` (`web.search`, `web.research`) + `Mcp/` (30 secret-synced tools) | Schema validation and per-tool confirmation flags |
| **Task Manager** | `Task/` (`taskStore.ts` statuses) | Scheduled triggers, background workers, and retry backoff |
| **Model / Intelligence Router** | `Topic/` + `Router/` (100% deterministic, zero API key) | Optional `ModelRouter/` slot (OpenAI / Claude / Gemini / local LLM) with deterministic fast-path |
| **Permissions & Security** | `Role/` (`owner`, `operator`, `assistant`, `guest`), `Telegram/accessControl.ts`, `LilyAi/mcpToolRoutes.ts` | Per-profile & per-channel policy rules |
| **Communication Interfaces** | `Discord/`, `Telegram/`, `Frontend/Webserverstart.ts` (`/api/*`) | Additional clients (e.g. Android / WebSocket) emitting `NormalizedMessage` |
| **Learning & Preferences** | `Memory/facts` (`remember k=v`) | Explicit feedback capture and adaptive preference updates |

---

## 3. Target Runtime Pipeline

```text
  Discord / Telegram / HTTP / Android
                  │
                  ▼  NormalizedMessage
         ┌─────────────────┐
         │  AgentCore      │  Orchestrates turn lifecycle
         └────────┬────────┘
                  ▼
         ┌─────────────────┐
         │ Role & Security │  Resolves owner / operator / assistant / guest
         └────────┬────────┘
                  ▼
         ┌─────────────────┐
         │ Context Builder │  Loads active Personality profile, Memory, Tasks, Topic
         └────────┬────────┘
                  ▼
         ┌─────────────────┐
         │ Behavior Policy │  (Planned) Checks missing info / write confirmation
         └────────┬────────┘
                  ▼
      ┌───────────┴───────────┐
      ▼                       ▼
┌──────────────┐      ┌──────────────────┐
│ Deterministic│      │ Optional Model   │  (Future provider-agnostic slot:
│ Router Rules │      │ Router / LLM     │   local, Gemini, OpenAI, Claude)
└──────┬───────┘      └───────┬──────────┘
       └──────────┬───────────┘
                  ▼
         ┌─────────────────┐
         │ Tools / Mcp Hub │  Authorized execution (web, uma_*, discord_*, etc.)
         └────────┬────────┘
                  ▼
         ┌─────────────────┐
         │ Response + Mem  │  Tone formatting, channel truncation, turn persistence
         └─────────────────┘
```

---

## 4. Multi-Profile Personality Concept

Multiple assistant personas share the exact same **Memory**, **Tools**, **Mcp**, **Role Security**, and **Runtime**, swapping only identity, tone, and behavior policies:

- **`lily` (Default Companion)**: Concise/friendly tone, balanced read tools, asks before mutating state.
- **`researcher` (Deep Analysis)**: Technical/structured tone, prioritizes `web.search`, `web.research`, and cited summaries.
- **`operator` (Ops & Club Control)**: Direct status-oriented tone, focused on `uma_*`, `notifications_*`, tasks, and system health.

---

## 5. Architectural Direction Decision

1. **Reusable Model-Loadable Package** — Minimal library providing prompt/behavior/tool wrappers that external agents import.
2. **Standalone Assistant Platform *(Current Trajectory)*** — Self-contained runtime managing channels (`Discord`, `Telegram`, `HTTP`), persistent `Memory` & `Task` stores, `Role` permissions, `Tools`, and universal `Mcp` ports, where LLMs are treated as interchangeable intelligence plugins rather than the architecture itself.
