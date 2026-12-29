<p align="center">
  <img src="public/logo.png" alt="Smart AI Logo" width="96" height="96" />
</p>

# Smart AI — AI Agent Orchestrator

**Route • Run • Orchestrate • Monitor**

Smart AI is a unified control center for orchestrating multiple local AI CLI tools (`agy-cli`, `claude-cli`, `chatgpt-cli` / Codex, `gemini-cli`, `ollama-local`) and paid API fallbacks (`openai-api`, `claude-api`) that remembers your conversation, lets one AI check another, and moves the work to the next AI when one reaches its limit. `@MCP` servers give the AIs more tools, and `/Plugins` run a command of yours or add a text.

---

## Screenshots

These are from version 1.4.0. The menu and the light theme look different now.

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

### 1. Top bar
- **LIVE / DEMO:** LIVE asks your real AIs. DEMO shows made-up answers and sends nothing.
- **Routing Policy:** which AI is picked first: the one with the most quota left, only local and signed-in tools, the fastest, or each in turn.
- **Refresh usage** asks the tools again. The sun or moon changes the theme. Everything is saved by itself.

### 2. Dashboard
- **Search** (Ctrl K) finds chats, tasks, AIs, servers and plugins.
- Which AIs are ready, what is left of their limits, and what they did. Figures come from real runs or from the tools; estimates are marked, and what a tool does not tell is shown as "not reported".

### 3. Tasks
1. Choose a folder and type the task.
2. Choose a **Mode**: `Smart Auto-Distribute` (one AI works, another checks), `Single Best Agent`, or `Parallel Consensus` (several answers, then a comparison).
3. **Preview Route** shows the plan, **Assign & Run** starts it. **Stop** ends it at any time.

If an AI reaches its limit, one from another provider goes on with what was already done.

### 4. AIs and Settings
- Sign in to a tool, add an API key, and choose the account and the model for each AI.
- **Settings** has the time limit for a run, whether paid keys may be picked by themselves, and whether the AI tools may change files. That last one is off until you turn it on. Your name, the theme, colors and font are there too.

### 5. Tools: MCP servers and plugins
- **Plugins:** Use **+ Add Custom Plugin** to make a `/name` that runs a command before the message (`Pre-Prompt Command`), after the answer (`Post-Response Command`), or adds a text (`System Addon`). A command is one program without a shell, runs in the project folder, and only after you allowed exactly that command.
- **MCP Servers:** Use **+ Add MCP Server** to add a program (`stdio`) or an address (`http`). **Check** really starts or calls it and lists its tools. Write its `@name` in a message to use it. It is built for Claude Code, Codex and Gemini CLI from their documentation, and has not been tried with the real tools yet. Antigravity only uses the servers in its own settings.

### 6. Chat
- Start a new session with **+ New Chat** (Ctrl N in the desktop app), send with Ctrl Enter, pick or expand a **Project folder**, attach `@MCP` or `/Plugin` tokens, and send prompts while monitoring all 7 agents and daily usage in the right-hand **Agent Fleet** rail.
