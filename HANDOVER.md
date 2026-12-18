# AI Agent Handover — Smart AI (AI Agent Orchestrator)

This document summarizes everything built so far in **Smart AI** (`d:\Ai app\Agent`) so another AI agent can immediately pick up development, maintenance, or further backend wiring.

---

## 1. Repository & Version Info
- **Product Name:** Smart AI — AI Agent Orchestrator (*Route • Run • Orchestrate • Monitor*)
- **Package Name & Version:** `smart-ai` @ `1.1.0` (`package.json`)
- **GitHub Repository:** `https://github.com/Vishu886/Smart-AI` (branch: `main`)
- **Latest Pushed Commit:** `e7369ca` (`Add Smart AI logo, Electron desktop build, and Windows .exe`)
- **Standing User Rule:** Every time application changes are made and pushed to GitHub, **bump the version** in `package.json` (and update the corresponding `Smart-AI-<version>.exe` artifact and `README.md` references when rebuilding).

---

## 2. Tech Stack & Desktop Packaging
- **Frontend:** React 19, TypeScript 5.7, Vite 6 (`base: './'` in `vite.config.ts`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`
- **Desktop Wrapper:** Electron 35 + `electron-builder` 25 (`win` `portable` x64 target)
  - **Why Electron instead of Tauri:** `cargo` and `rustc` are installed on the host, but MSVC `link.exe` (Visual Studio Build Tools) is missing, so `cargo tauri build` fails at link time. `src-tauri/` was removed and replaced with `electron/main.cjs` + `electron/preload.cjs`.
  - **Windows Build Note:** `package.json` sets `"signAndEditExecutable": false` under `build.win` so `electron-builder` skips extracting `winCodeSign` (which fails on Windows without Admin/Developer Mode due to macOS `.dylib` symlinks).
  - **Built Executable:** `release/Smart-AI-1.1.0.exe`. Rebuild with `npm run dist:win` after bumping version.

---

## 3. File Structure
```text
d:\Ai app\Agent\
├── build/
│   ├── icon.ico                   # Multi-size Windows icon for .exe
│   └── icon.png                   # 512x512 RGBA icon
├── electron/
│   ├── main.cjs                   # Electron main process + IPC handlers (CLI scan, OAuth, API verify, Ollama, disk state)
│   └── preload.cjs                # Exposes window.smartAi IPC bridge via contextBridge
├── public/
│   └── logo.png                   # 256x256 app logo (favicon & header)
├── reference/                     # 9 original UI design screenshots
├── release/
│   └── Smart-AI-1.0.0.exe         # Built portable Windows executable (tracked in git)
├── src/
│   ├── assets/logo.png            # App logo asset
│   ├── components/
│   │   ├── AgentCard.tsx          # CompactAgentCard + FullAgentStateCard (all 6 states) + Tier/Status badges
│   │   ├── AppShell.tsx           # Top status bar, LIVE/DEMO toggle, routing policy, editable user name, h-screen shell
│   │   └── AutocompleteComposer.tsx # @MCP & /Plugin keyboard-navigable popovers + inline pills
│   ├── context/
│   │   └── OrchestratorContext.tsx # Global state, editable userName, clean chat/pins, real account linking
│   ├── data/
│   │   └── mockData.ts            # Initial 7 agents, accounts, MCPs, plugins, tasks (empty initial chats & pins)
│   ├── types/
│   │   └── orchestrator.ts        # TypeScript interfaces for all domain models
│   ├── utils/
│   │   └── realBridge.ts          # Electron IPC + browser fetch fallback for real API/Ollama/OAuth/CLI checks
│   ├── views/
│   │   ├── AccountsView.tsx       # Real CLI sync, Browser OAuth launch, live OpenAI key verify & Ollama endpoint test
│   │   ├── ChatView.tsx           # 3-column Chat & Fleet (220px sidebar, consistent scale, editable name, clean pins/history)
│   │   ├── DashboardView.tsx      # Hero card (uses userName), 2x2 KPIs, 7 agents, Quick Actions, Usage charts, Activity
│   │   ├── HistorySettingsView.tsx # Execution History & Settings/Policy views
│   │   ├── McpServersView.tsx     # Register MCP form + Orchestrator & Discovered MCPs
│   │   ├── PluginsView.tsx        # New Custom Plugin form + Orchestrator & Discovered Plugins
│   │   ├── SpecSheetView.tsx      # Component Spec Sheet (6/6 states, popovers, W3C tokens)
│   │   └── TasksRoutingView.tsx   # Task Composer, Route Preview table, Live Trace, Step Outputs
│   ├── App.tsx                    # View router inside OrchestratorProvider & AppShell
│   ├── index.css                  # W3C design tokens (dark/light CSS vars), Inter & JetBrains Mono
│   └── main.tsx                   # React entry point
├── index.html                     # Loads Inter & JetBrains Mono fonts, ./logo.png favicon
├── package.json                   # Scripts (dev, build, dist:win) + electron-builder config
├── vite.config.ts                 # Vite + React + Tailwind v4 with base: './'
├── README.md                      # Repo documentation with screenshots & usage guide
└── HANDOVER.md                    # This handover document
```

---

## 4. What Works Today vs. What Is Still Simulated

### Implemented & Verified
- **Editable AI User Name:** Clicking `Hi, <Name>!` in the left sidebar (or `<Name>` in the Chat & Fleet footer) lets you edit the name the AI calls you. Saved to `localStorage` (`smart_ai_user_name`) and Electron disk state, and reflected across Dashboard (`Good Evening, <Name>!`), Chat (`Good evening, <Name>.`), and agent orchestration replies.
- **Consistent UI Scale & Unified Sidebar:**
  - `AppShell` renders the exact same `220px` main left sidebar across **all** views—with editable `Hi, <Name>!`, all 9 nav items, and a persistent **New Chat + Pinned Projects + Chat History** section directly under **Spec & Tokens** with its own independent scroll container (`overflow-y-auto`). The `Go Premium` card was removed.
  - `ChatView` has only the wide Center Chat Stage (with Project Composer + `Pin` button) and the right `Agent Fleet (7)` + `Usage (Today)` rail. `Pinned Projects` and `Chat History` start empty and persist in `localStorage`.
- **Clean Starting State (Zero Pre-Filled Mock Accounts/Metrics):**
  - `INITIAL_ACCOUNTS`, `INITIAL_TASKS`, `INITIAL_CHAT_THREADS`, `INITIAL_PINNED_PROJECTS`, `INITIAL_ROUTE_PLAN`, `INITIAL_TRACE_LOGS`, and `INITIAL_STEP_OUTPUTS` in `src/data/mockData.ts` all start empty (`[]`).
  - `OrchestratorContext` uses `smart_ai_accounts_v2` in `localStorage` and filters to `isReal` accounts only, so no fake emails or mock accounts appear.
  - `DashboardView` and `ChatView` compute `Tasks Run`, `Requests`, `Tokens`, `Total Spend`, `Live Routing Activity`, and the **Agent Usage** donut chart + percentages (`agy-cli`, `claude-cli`, `chatgpt-cli`, `gemini-cli`) directly from actual `tasks` and `agents` (`rpdUsed`) state—starting at `0` / `0%` / `$0.00` / `Idle`.
- **Real Account Linking, Live Inference & Folder Picker:**
  - `AccountsView` includes **Sync Real CLIs** (Electron `scan-local-env`), **Verify** (OpenAI API key), **Test Local Endpoint** (Ollama), and **Add Another Account** / **Connect Provider** with an **API / Auth Key** field + **Get Key** link (`https://antigravity.google/` for Antigravity, `https://aistudio.google.com/apikey` for Gemini, `https://console.anthropic.com/settings/keys` for Claude, `https://platform.openai.com/api-keys` for OpenAI) + **Verify & Link Account** live validation.
  - `src/utils/realBridge.ts` (`runRealInference`) executes real prompts directly in both Browser and Electron against Gemini (`gemini-2.5-flash`), OpenAI (`gpt-4o-mini`), Anthropic (`claude-3-5-haiku-latest`), Ollama (`llama3.2`), or local CLI binaries in Electron. When no valid key is linked, `ChatView` clearly reports `Missing live credentials` instead of returning canned mock replies.
  - `ChatView` **Choose folder** opens Electron's native directory dialog when in the `.exe`, or `window.showDirectoryPicker()` / `<input webkitdirectory>` in the browser.
  - **Native Folder Picker:** `Choose folder` in `ChatView` opens Electron's native directory dialog when running in the desktop app.
- **Interactive Orchestration UI:** All 7+ views, 6 Agent Card states, `@MCP` & `/Plugin` autocomplete popovers, and `Tasks & Routing` simulation (`Assign & Run` with 429 failover) work cleanly (verified via `npm run build` and headless browser at `1440x900` with 0 console/page errors).

### Partially Wired / Remaining Backend Work
- **CLI Subprocess Execution in `Tasks & Routing`:** `ChatView` calls real `openai-api` or `ollama-local` via `window.smartAi.runAgentPrompt` when in `LIVE` mode inside Electron, while `Tasks & Routing` (`assignAndRunTask`) still uses the multi-step 429 failover simulator and `agy`/`claude`/`codex`/`gemini` CLI stdout streaming is not yet wired.
- **SQLite Persistence:** Electron currently persists state (`userName`, `accounts`, `pinnedProjects`, `chatThreads`) to JSON (`userData/smart-ai-state.json`) + `localStorage` rather than `orchestrator.db` SQLite.

---

## 5. Commands Reference
- `npm run dev` — Start Vite dev server at `http://localhost:5173/`
- `npm run build` — TypeScript check (`tsc -b`) + Vite production build (`dist/`)
- `npm run dist:win` — Build `dist/` and package portable `release/Smart-AI-<version>.exe`

---

## 6. Recommended Next Steps for the Next Agent
1. Extend `ipcMain.handle('run-agent-prompt')` in `electron/main.cjs` to spawn `agy`, `claude`, `codex`, and `gemini` CLI processes in the selected `folderPath` and stream stdout/stderr chunks to the renderer for `Tasks & Routing` and `ChatView`.
2. Optionally migrate `userData/smart-ai-state.json` to SQLite (`orchestrator.db`) for full task/token history querying.
3. Bump `version` in `package.json` (e.g., `1.0.1`), run `npm run dist:win`, update `README.md`, and push to `origin/main`.
