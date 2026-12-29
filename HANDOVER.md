# Handover: Smart AI v2

Work happens on the branch `smart-ai/v2`. The plan with all five stages is in `docs/HANDOFF-v2.md`.
The plan and Stages 1 to 3 are on GitHub in that branch; `main` is still version 1.4.0. Each push of a later stage, a pull request and a release need the owner's yes first.

## Where it stands (30 December 2026)

| Stage | State |
|---|---|
| 1. Safe base | Done |
| 2. Honest core | Done |
| 3. MCP servers and plugins | Done |
| 4. Polish | Done |
| 5. Release | Next |

### What Stage 1 changed
- **No shell.** `electron/findTool.cjs` finds a tool in PATH and, for an npm `.cmd` file, works out the program behind it. `electron/runProcess.cjs` starts that directly. The prompt goes through stdin. A `.cmd` file that cannot be read is refused.
- **One adapter per tool** in `electron/adapters.cjs`, with the source of each flag at the top. Real errors reach the page with a reason (`limit`, `login`, `timeout`, `stopped`, `missing`, `folder`, `trust`, `other`). A run is never repeated by itself.
- **The address used by `npm run dev`** (`electron/guard.cjs`, `electron/devServer.cjs`) only answers our own page: host, origin, POST, JSON and a new token at each start. `npm run preview` has no access to the tools at all.
- **Keys** (`electron/keys.cjs`) are encrypted by the operating system and never go back to the page. Without encryption they last until the app closes. Keys saved by 1.4.0 are moved, and the plain copies are erased only after every key was read back (`src/core/oldKeys.ts`).
- **Folders** (`electron/folders.cjs`): tools only work in folders picked in the app's own window. In `npm run dev` that is the folder it was started in, plus `SMART_AI_FOLDERS`. Gemini asks once for each folder; in dev mode set `SMART_AI_TRUST_GEMINI=1`.
- **Electron**: sandbox, no navigation or new windows, a check of who is calling, no extra permissions, one copy at a time, and a content policy in the built page.
- **Packages**: Electron 35 to 45, electron-builder 25 to 26. `npm audit` went from 18 reports (1 critical, 13 high) to 8 (1 high, 7 moderate). All 8 are inside electron-builder, which only runs when you make the .exe; the app itself has none. A fix needs electron-builder 27, which is not out yet.
- **CI** in `.github/workflows/check.yml` for Windows and Linux runs on every push.

### What Stage 2 changed
- **The big context is split**: `src/core/` holds the rules without any React and is what the tests cover, `src/context/use*.ts` holds the state, and `useOrchestrator()` still gives the screens everything.
- **Chat remembers.** A tool goes on with its own session while that has heard every message; otherwise the whole chat is sent (`src/core/conversation.ts`). After any failure the whole chat is sent.
- **Failover** (`src/core/failover.ts`) only happens at a limit, in chat and in every task step. The next AI is from another provider and gets the chat, what was already written and the request. Paid keys are only picked by themselves when nothing free is set up, or when the user allowed it in Settings.
- **Tasks** (`src/core/taskRunner.ts`) run every step: work, then a check by another AI, or several opinions and a comparison. Only the work step may change files.
- **"AI tools may change files"** is a setting, off by default, and is passed to every tool (`electron/adapters.cjs`).
- **Routing** (`src/core/routing.ts`): the four policies really change the order. Preview, chat, tasks and failover ask the same function.
- **Figures** are counted from real runs or reported by the tools. An estimate says so and never blocks or ranks an AI. Unknown is shown as "not reported". The price Claude Code prints is what the run would cost with a key, and is labelled like that.
- **DEMO** sends nothing; the gate is in `src/utils/realBridge.ts`.
- **One saved state** with a version: `smart-ai-state-2.json` next to the old file, or `smart_ai_state_v2` in the browser. A damaged one is set aside, a newer one is left alone. Keys are never in it.
- Stop button, time limit, live text for every AI, live model lists for keys and Ollama.

### What Stage 3 changed
- **`@name` gives the AI an MCP server** for the rest of that chat, or for the working step of a task. `electron/mcp.cjs` starts or calls the server itself first and asks for its tools. If that fails, nothing is sent to the AI. **Check** in Tools does the same, and nothing is called connected without it.
- **How each tool gets it** (`electron/adapters.cjs`, sources at the top): Claude through `--mcp-config` with a temporary file, Codex through `-c`, Gemini through an extra lowest layer of settings. The user's own settings are never written. Antigravity has no way to do this for one run, so it only uses servers from its own settings. AIs that work with an API key get none.
- **Which tools:** while "AI tools may change files" is off, only those the server marks as reading, unless the user ticked "Always allow all its tools". The mark comes from the server, so it is only as honest as the server.
- **`/name` uses a plugin** (`src/core/extensions.ts`): a command before the message, a command after the answer, or a text. A command is one program without a shell (`electron/commandLine.cjs`). Its output is shown and goes to the AI; what was sent is under "Sent along with it".
- **Nothing starts without a yes** (`electron/approvals.cjs`): for exactly this command in this folder, or exactly this server with these values. The desktop app asks in its own window, which the page cannot answer. `npm run dev` asks in the page and forgets the answer when it stops.
- **Passwords for servers** are kept with the API keys (`mcp:<id>:<name>`). The page and the saved state only know their names.
- **Ready-made plugins**: those that could not work are gone, and those whose program is missing are not shown. `npx --no` never downloads anything.

### What Stage 4 changed
- **First-run page** (`src/views/SetupView.tsx`): name, AIs found, folder. All of it can be left out and it starts no AI. `settings.setupDone` decides; it is only false for somebody without any saved state, old or new. Settings can show the page again.
- **No default name.** Without one the AIs are told none and the app greets without it. Somebody who used 1.4.0 keeps the name that was saved, also if it was the old default.
- **Menu:** Dashboard, Chat, Tasks, History, AIs, Tools (MCP servers and plugins), Settings. The component sheet is opened from Settings, and colors and font are in Settings. Save Config, the bell and the window buttons that did nothing are gone. In a narrow window every screen and the list of chats can be reached.
- **Colors** are only written in `src/index.css`, by role, for both themes. `tests/theme.test.ts` measures the contrast (4.5:1) and fails when a color is written anywhere else. Code is dark in both themes (`.always-dark`). Own colors belong to one theme now. White on the hover color, and the text colors of the light theme, were changed for this.
- **Fonts** (Inter, JetBrains Mono, both OFL) come with the app from the `@fontsource-variable` packages. Their licenses are in `public/licenses` and must stay there. Nothing is loaded from the internet. The text size in Settings now changes the whole page.
- **Keyboard:** a visible focus, Ctrl K (search), Ctrl N (new chat, desktop app only, because browsers keep it), Ctrl Enter (send), and the lists, history and dialogs. Every field has a name for screen readers.
- **Search** (`src/core/search.ts`) finds chats, tasks, AIs, servers and plugins.
- **Errors:** when the saved state cannot be loaded the app shows that and does not start, so an empty state can never be saved over the real one. A file that another program holds is no longer taken for a damaged one. When saving fails it stays on the screen with a button to try again. A screen that breaks does not take the others with it.
- Text that was typed but not sent survives a look at another screen. Deleting a chat takes a second press.

### Tests
`npm test`. The tools in `tests/standIn.ts` are stand-ins: **never let a test start a real AI tool or read the real home folder.**

### Not checked yet
- A real Windows computer: npm's own `.cmd` files, stopping a tool, sign-in windows, the key store.
- The packed .exe. The Electron window itself was tried on Linux with stand-in tools: folders, runs, old state, blocked navigation, blocked web access and the single copy all worked.
- The real tools. The output formats and the permission flags come from their documentation. Try "may change files" off with each real tool first, in a folder that does not matter.
- Stage 4 on Windows and in Firefox or Safari. It was tried in Chromium and in the built app in Electron on Linux, with stand-in tools, in both themes. The CI passed on Windows and Linux for Stage 3.
- A real screen reader. Names, roles and contrast were checked by script.
- **MCP with the real tools and a real server.** Tested with stand-ins that read the settings the way the documentation says. Open questions: whether `codex exec` still refuses tools marked as destructive, and whether Gemini accepts `trust` from that layer of settings.
- Servers that need a sign-in in the browser (OAuth) cannot be added. Those with a fixed header can.

### Known limits
- **"Always allow" covers the command, not what it starts.** An AI that may change files can change the script behind an allowed `npm run lint`.
- Servers in Codex's own settings are not found, because that file is TOML.
- "Work" and "personal" use of the same tool needs separate config folders for each tool. The app only knows one sign-in per tool, plus keys. It never switches between accounts of one provider by itself.
- `PlannerView` and its three parts are not reachable from the app. That was already so in 1.4.0. Stage 5 should bring them back or remove them.
- The pictures in the README are from 1.4.0.

---

# Older notes, from version 1.4.0

Where these disagree with the part above, the part above is right.

## 1. Repository & Version Info
- **Product Name:** Smart AI — AI Agent Orchestrator (*Route • Run • Orchestrate • Monitor*)
- **Package Name & Version:** `smart-ai` @ `1.4.0` (`package.json`)
- **GitHub Repository:** `https://github.com/Vishu886/Smart-AI` (branch: `main`)
- **Latest Pushed Release:** `v1.4.0` (`https://github.com/Vishu886/Smart-AI/releases/tag/v1.4.0`, commit `749883e`)
- **Standing User Rule:** Every time application changes are made and pushed to GitHub, **bump the version** in `package.json` (and update the corresponding `Smart-AI-<version>.exe` artifact and `README.md` references when rebuilding).

---

## 2. Tech Stack & Desktop Packaging
- **Frontend:** React 19, TypeScript 5.7, Vite 6 (`base: './'` in `vite.config.ts`), Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`
- **Desktop Wrapper:** Electron 35 + `electron-builder` 25 (`win` `portable` x64 target)
  - **Why Electron instead of Tauri:** `cargo` and `rustc` are installed on the host, but MSVC `link.exe` (Visual Studio Build Tools) is missing, so `cargo tauri build` fails at link time. `src-tauri/` was removed and replaced with `electron/main.cjs` + `electron/preload.cjs`.
  - **Windows Build Note:** `package.json` sets `"signAndEditExecutable": false` under `build.win` so `electron-builder` skips extracting `winCodeSign` (which fails on Windows without Admin/Developer Mode due to macOS `.dylib` symlinks).
  - **Built Executable:** `release/Smart-AI-1.4.0.exe`. Rebuild with `npm run dist:win` after bumping version.

---

## 3. File Structure
```text
d:\Ai app\Agent\
├── build/
│   ├── icon.ico                   # Multi-size Windows icon for .exe
│   └── icon.png                   # 512x512 RGBA icon
├── electron/
│   ├── localBridge.cjs            # Shared Node.js bridge (CLI scan, OAuth, API verify, Ollama, CLI execution)
│   ├── main.cjs                   # Electron main process (delegates IPC to localBridge.cjs)
│   └── preload.cjs                # Exposes window.smartAi IPC bridge via contextBridge
├── public/
│   └── logo.png                   # 256x256 app logo (favicon & header)
├── reference/                     # 9 original UI design screenshots
├── release/
│   └── Smart-AI-1.0.0.exe         # Built portable Windows executable (tracked in git)
├── src/
│   ├── assets/logo.png            # App logo asset
│   ├── components/
│   │   ├── AgentActivityFeed.tsx  # Real-time CLI Execution Log (auto-grouping, 1s timers, ctrl+o expand)
│   │   ├── AgentCard.tsx          # CompactAgentCard + FullAgentStateCard (all 6 states) + Tier/Status badges
│   │   ├── AgentLoopView.tsx     # 5-stage visual agent loop simulator (Context -> Verify)
│   │   ├── AppShell.tsx           # Top status bar, LIVE/DEMO toggle, routing policy, editable user name, h-screen shell
│   │   ├── AutocompleteComposer.tsx # @MCP & /Plugin keyboard-navigable popovers + inline pills
│   │   ├── TaskPrioritizer.tsx    # DAG topological sort task builder & parallel execution waves
│   │   └── TokenEstimator.tsx     # Prompt token estimator, sliders, compounding table & tips
│   ├── core/
│   │   ├── presets.ts             # Sample prompt & workflow presets for Planner
│   │   ├── prioritizer.ts         # Phase-aware Kahn's topological sort & parallel wave grouping
│   │   ├── routingProtocol.ts     # Tier 1/2/3 + effort-level classifier, 90% quota detector & handover generator
│   │   ├── tokenizer.ts           # Prose/Code/Mixed token estimation & multi-turn compounding
│   │   └── types.ts               # Core Planner TypeScript interfaces
│   ├── context/
│   │   └── OrchestratorContext.tsx # Global state, editable userName, clean chat/pins, real account linking
│   ├── data/
│   │   ├── marketplacePlugins.ts  # 30 curated community & official /slash-command marketplace plugins
│   │   └── mockData.ts            # Initial 7 agents, accounts, MCPs, plugins, tasks (empty initial chats & pins)
│   ├── types/
│   │   └── orchestrator.ts        # TypeScript interfaces for all domain models
│   ├── utils/
│   │   ├── customTheme.ts         # Live UI color palette & typography customizer (localStorage persisted)
│   │   └── realBridge.ts          # Electron IPC + browser fetch fallback for real API/Ollama/OAuth/CLI checks
│   ├── views/
│   │   ├── AccountsView.tsx       # Real CLI sync, Browser OAuth launch, live OpenAI key verify & Ollama endpoint test
│   │   ├── ChatView.tsx           # 3-column Chat & Fleet (220px sidebar, consistent scale, editable name, clean pins/history)
│   │   ├── DashboardView.tsx      # Hero card (uses userName), 2x2 KPIs, 7 agents, Quick Actions, Usage charts, Activity
│   │   ├── HistorySettingsView.tsx # Execution History & Settings/Policy views
│   │   ├── McpServersView.tsx     # Register MCP form + Orchestrator & Discovered MCPs
│   │   ├── PlannerView.tsx        # Token & Task Planner (TokenEstimator + TaskPrioritizer + AgentLoopView)
│   │   ├── PluginsView.tsx        # New Custom Plugin form, Orchestrator & Discovered Plugins, 30-plugin Marketplace
│   │   ├── SpecSheetView.tsx      # Live Agent States (01-02), Interactive @MCP//Plugin Popovers (03), Custom UI Theme (04)
│   │   └── TasksRoutingView.tsx   # Task Composer (Context Change/Clear, custom Mode/Target dropdowns), Route Preview, Live Trace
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
  - `ChatView` renders `AgentActivityFeed` (`src/components/AgentActivityFeed.tsx`) chronologically below the user prompt and above the final response—streaming `thought` (`Thinking... Xs` / `Thought for Xs`), `explore`, `edit`, and `command` (`Running (...)` + `└ Running command... Xs` / `Ran (...)` / `Failed (...)`) with consecutive completed step auto-grouping, `ctrl+o` / click expand/collapse, and smart auto-scroll.
  - `ChatView` responses use `MarkdownResponse` (`src/components/MarkdownResponse.tsx`): all fenced code blocks render in `CodeBlockPanel` (syntax-highlighted **Viewer** + editable **Editor** + **Copy** / **Download**), and writing/email/prompt/document responses render in `WritingBlockPanel` (editable title, **Rich View** / **Edit** with formatting toolbar, **Copy**, **Expand**, and `.md`/`.txt` export).
- **Clean Starting State (Zero Pre-Filled Mock Accounts/Metrics):**
  - `INITIAL_ACCOUNTS`, `INITIAL_TASKS`, `INITIAL_CHAT_THREADS`, `INITIAL_PINNED_PROJECTS`, `INITIAL_ROUTE_PLAN`, `INITIAL_TRACE_LOGS`, and `INITIAL_STEP_OUTPUTS` in `src/data/mockData.ts` all start empty (`[]`).
  - `OrchestratorContext` uses `smart_ai_accounts_v2` in `localStorage` and filters to `isReal` accounts only, so no fake emails or mock accounts appear.
  - `DashboardView` and `ChatView` compute `Tasks Run`, `Requests`, `Tokens`, `Total Spend`, `Live Routing Activity`, and the **Agent Usage** donut chart + percentages (`agy-cli`, `claude-cli`, `chatgpt-cli`, `gemini-cli`) directly from actual `tasks` and `agents` (`rpdUsed`) state—starting at `0` / `0%` / `$0.00` / `Idle`.
- **Real Account Linking, Live Inference & Folder Picker:**
  - `electron/localBridge.cjs` + `vite.config.ts` (`localBridgePlugin()`) expose `/api/local/scan`, `/api/local/run`, `/api/local/run-stream` (SSE), `/api/local/login`, `/api/local/verify`, and `/api/local/ollama` in **both** Browser (`npm run dev`) and Electron (`.exe`, via `run-agent-stream` + `agent-stream-event` IPC).
  - `runAgentPromptStream()` uses `spawn` with `agy -p <prompt> --output-format stream-json` to stream live thoughts (`○ Thought for Xs`), tool calls (`● Running (...)` / `● Ran (...)`), partial text deltas, and live step progress (`X/5 steps • Working...`) directly into **Chat & Fleet**.
  - `syncLocalEnvironment()` automatically detects installed CLIs (`agy`, `claude`, `codex`, `gemini`, `ollama`), reads active `~/.gemini/google_accounts.json` and `~/.claude.json` sessions, discovers local MCPs/plugins, and marks ready CLIs as `READY` without requiring manual key re-entry.
  - `AccountsView` shows real plan tiers (`PRO` from `~/.claude.json`, `PERSONAL` from `~/.gemini/settings.json`), live 5h/weekly quotas (`agy usage --json`), and supports `forceNew` multi-account login, **Verify** (OpenAI API key), **Test Local Endpoint** (Ollama), and **Add Another Account** / **Connect Provider** with **API / Auth Key** validation.
  - `DashboardView` **Managed AI Agents** cards display each agent's real native usage system:
    - `agy-cli`: Live `5h Limit` & `Weekly` percentages with live ticking seconds (`Xh XXm XXs`, `Xd Xh XXm XXs`) from `agy usage --json`.
    - `claude-cli`: Live `5h Limit` & `Weekly` rolling window percentages + ticking countdowns computed from `~/.claude.json` & `~/.claude/history.jsonl`.
    - `chatgpt-cli`, `gemini-cli`: `RPM` & `RPD` rate limit meters.
    - `openai-api`, `claude-api`: Daily `Spend` (`$X.XX / $2.00`) & `RPD` meters.
    - `ollama-local`: `Local Endpoint` status (`Running (Unlimited)` or `Offline`).
  - `PluginsView` includes a **30-plugin Marketplace** (`src/data/marketplacePlugins.ts`) with search & 7 category filters, 1-click install, and refined **Discovered Local CLI Plugins** cards with enable/disable toggles.
  - `SpecSheetView` displays **Tier Meaning & Live Agent Status** (01-02, no fake cooldown timers), interactive **@MCP & /Plugin** test box (03), and live **Custom UI Colors & Typography** editor (04, persisted via `src/utils/customTheme.ts`).
  - `TasksRoutingView` uses custom themed `ComposerDropdown` controls for `Mode:` and `Target:`, real `activeFolder` context (`Change` / `Clear`), and executes real prompts via `runRealInference` in `LIVE` mode.
  - `AppShell` displays a **90% Quota Threshold Reached** banner when any active agent has ≤10% quota remaining, with 1-click **Generate HANDOVER.md & Copy Prompt** (`/api/local/save-handover` / Electron IPC).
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
