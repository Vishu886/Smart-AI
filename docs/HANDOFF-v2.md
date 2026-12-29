# Smart AI v2: plan

Based on a review of v1.4.0 (45dbe7b). Built stage by stage on branch `smart-ai/v2`.

## Vision

One desktop app that sends each job to the right AI you already have, and always shows what really happened.
- One place to ask: type a task once, it picks Claude, Codex, Gemini, Antigravity or a local model, and says why.
- Work survives a limit: when one AI runs out, the next picks up with the conversation and the work so far.
- Nothing is faked: every number, step and status is measured, marked as an estimate, or not shown.
- You stay in charge: it asks before it changes files, runs commands or spends money.
- Safe by default: keys encrypted, other websites can't reach the app.
Not a way around usage limits: it moves work to a different AI, never automatically to a second account of the same one.

## Stage 1, safe base

1. Start the AI command line tools directly, never through a shell, with the prompt through stdin where the tool supports it.
2. Tighten the local address used by `npm run dev`: only our own page may use it, and only for folders the user picked.
3. Keep API keys encrypted in the main process with Electron safeStorage. Never hand a key back to the page. Move old keys over, then erase the old copies.
4. Ask once per folder before Gemini is told to trust it.
5. Electron: sandbox, content security policy, no navigation or new windows, checked IPC input.
6. Update Electron, electron-builder and the lockfile.
Done when: a prompt full of special characters arrives byte for byte on a stand-in .cmd-style tool, and a request from another origin is refused, both with tests. Add a CI workflow file.

## Stage 2, honest core

- Split src/context/OrchestratorContext.tsx (1,563 lines) into accounts, routing, tasks, chat and settings.
- One adapter per AI tool: start, stream, stop, resume, usage. Check each CLI's current flags in its own help or docs, not from memory.
- Chat: sendChatMessage sends only the newest message. Send the conversation, or use the tool's own resume.
- Tasks: assignAndRunTask runs only plan[0]. Run every step and pass results on. Parallel Consensus should ask several AIs and have one compare them.
- Limits: only Tasks fails over, and it loses context. Do it in chat too, carrying the context.
- Accounts: activeAccountId is never used. Make it a manual profile choice (work or personal), and remove automatic rotation between accounts of the same provider.
- routingPolicy only changes a label. Make it change the pick, with tests.
- DEMO mode still makes real calls. It must make none.
- Claude usage is guessed from ~/.claude/history.jsonl against fixed caps. Use a real figure if the tool gives one, otherwise label it an estimate. Same for the fixed '$0.01' and '$0.00' costs and the "Verify" steps that never run.
- Model names are fixed and partly old. Fetch the provider's live list and let the user pick.
- CLI calls are cut at 120 s, and a timed-out call with partial output counts as a success. Add Stop, live output for every tool, a setting for the limit, and report timeouts as such.
- loadDiskState restores only the name. Keep one versioned state file for chats, tasks and settings, without keys.
Done when: a five-message chat remembers the first message, and a forced limit moves the work without losing it.

## Stage 3, extensions

- MCP servers are labels that always say Connected. Pass them to the CLI in its own config format and check the connection.
- Plugin commands never run. Run them only after the user approves that exact command, with output shown. Hide marketplace entries that can't run.
Done when: one MCP server and one plugin work from start to finish.

## Stage 4, polish

Short first-run setup, a simpler menu, clear empty and error states, keyboard use, readable light and dark themes, Spec and Tokens moved out of the menu, a neutral default name, fonts bundled instead of loaded from Google. Keep the current look, it's one of the best parts.

## Stage 5, release (later)

Test on a real Windows PC, installer, GitHub Releases instead of .exe files in the repo. Publishing waits for the maintainers' approval.
