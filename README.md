<p align="center">
  <img src="public/logo.png" alt="Smart AI Logo" width="96" height="96" />
</p>

# Smart AI — AI Agent Orchestrator

**Route • Run • Orchestrate • Monitor**

Smart AI is a unified control center for orchestrating multiple local AI CLI tools (`agy-cli`, `claude-cli`, `chatgpt-cli` / Codex, `gemini-cli`, `ollama-local`) and paid API fallbacks (`openai-api`, `claude-api`) with automatic quota management, multi-account OAuth rotation, `@MCP` server context injection, `/Plugin` hooks, and real-time 429 failover tracing.

---

## Screenshots

### 1. Dashboard
![Dashboard](reference/dashboard-v1.4.0.png)

### 2. Tasks & Routing (Smart Auto-Distribute & 429 Failover Trace)
![Tasks & Routing](reference/tasks-routing-v1.4.0.png)

### 3. Accounts & One-Click Login
![Accounts & Login](reference/Screenshot%202026-12-18%20131343.png)

### 4. Plugins, Marketplace & `/slash-command` Hooks
![Plugins](reference/plugins-v1.4.0.png)

### 5. MCP Servers (`@mention` Context)
![MCP Servers](reference/Screenshot%202026-12-18%20131358.png)

### 6. Chat & Active Conversation
![Chat & Fleet](reference/Screenshot%202026-12-18%20131445.png)

### 7. Component Spec Sheet, Live States & Custom UI Theme
![Component Spec Sheet](reference/spec-tokens-v1.4.0.png)

---

## Quick Start

### Prerequisites
- **Node.js** 18+ and **npm**

### Run Locally
```bash
git clone https://github.com/Vishu886/Smart-AI.git
cd Smart-AI
npm install
npm run dev
```
Open `http://localhost:5173/` in your browser.

In the browser, the AI tools may only work in the folder you started this from. To allow more folders, list them first, separated by `;` on Windows and `:` elsewhere:
```bash
SMART_AI_FOLDERS=/path/one:/path/two npm run dev
```
API keys typed in the browser are kept until you stop the server. The desktop app stores them encrypted.

### Production Build
```bash
npm run build
```

### Windows Desktop Executable (`.exe`)
Download the portable executable directly from [`release/Smart-AI-1.3.0.exe`](release/Smart-AI-1.3.0.exe), or build it locally:
```bash
npm run dist:win
```

---

## How to Use

### 1. Top Control Bar (Mode, Policy & Quotas)
- **LIVE (CLIs & APIs) / DEMO (Offline):** Toggle between simulated offline mode and live CLI/API orchestration state. Your selection persists in `localStorage`.
- **Routing Policy:** Choose how tasks are distributed across agents (`Free-First + Paid Fallback`, `Strict Free / Local Only`, `Lowest Latency`, or `Round-Robin Quota Balance`).
- **Reset Quotas / Save Config / Theme:** Reset all agent RPM/RPD counters to 100%, save configuration, or switch between dark and light themes.

### 2. Dashboard
- View fleet readiness (`3/7 Ready • 3 Free/CLI`), 30-day task volume, and spend at a glance.
- **Managed AI Agents:** Toggle individual agents on/off, monitor live **RPM** and **RPD** progress bars, and watch `COOLDOWN` timers count down automatically.
- **Live Routing Activity & Recent Tasks:** Track multi-step runs, 429 failovers, and click any recent task to jump to **Tasks & Routing**.

### 3. Tasks & Routing
1. Select your project context in the top-right dropdown (e.g., `agent-orchestrator-rs (Rust)`).
2. Type your task prompt in the **Task Composer**:
   - Type `@` to open the **MCP Servers & Files** popover (`Tab` or `Enter` to insert `@filesystem`, `@github`, `@postgres`, etc.).
   - Type `/` to open the **Plugins & Workflows** popover (`Tab` or `Enter` to attach `/security-audit`, `/docs-sync`, `/refactor`, etc.).
3. Choose an execution **Mode** (`Smart Auto-Distribute`, `Single Best Agent`, or `Parallel Consensus`) and **Target**.
4. Click **Preview Route** to inspect the scored step-by-step plan, or click **Assign & Run** (or press `Ctrl+Enter`) to run the task and watch the **Live Assignment & Failover Trace** and **Step Output Cards** update in real time.

### 4. Agents & Accounts
- Enable **Auto-Rotate Accounts on Limit** so Smart AI automatically switches to a backup account when an account hits HTTP 429.
- Click **Add Another Account** or **Connect Provider** to add OAuth accounts, **One-Click Browser OAuth** to re-authenticate expired sessions, or **Verify** / **Test Local Endpoint** for OpenAI API and Ollama (`http://localhost:11434`).

### 5. Plugins & MCP Servers
- **Plugins:** Use **+ Add Custom Plugin** to register a `/slash-command` trigger, hook type (`Pre-Prompt Command`, `Post-Response Command`, or `System Addon`), shell script, and target agents. Newly saved plugins immediately appear in the `/` composer autocomplete.
- **MCP Servers:** Use **+ Add MCP Server** to register a `@mention` trigger with `stdio` or `http` transport and attach it to specific agents. Newly saved servers immediately appear in the `@` composer autocomplete.

### 6. Chat & Fleet
- Start a new session with **+ New Chat**, pick or expand a **Project folder**, attach `@MCP` or `/Plugin` tokens, and send prompts while monitoring all 7 agents and daily usage in the right-hand **Agent Fleet** rail.
