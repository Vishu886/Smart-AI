import { PluginHook } from '../types/orchestrator';

export interface MarketplacePluginItem {
  id: string;
  name: string;
  trigger: string;
  hookType: PluginHook['hookType'];
  command: string;
  description: string;
  category:
    | 'Code Quality'
    | 'Testing & Debug'
    | 'Git & Docs'
    | 'Security'
    | 'Planning & Agents'
    | 'Cloud & Tools';
}

export const MARKETPLACE_CATEGORIES = [
  'All',
  'Code Quality',
  'Testing & Debug',
  'Git & Docs',
  'Security',
  'Planning & Agents',
  'Cloud & Tools',
] as const;

/**
 * Ready-made plugins. A command is one program without a shell. `npx --no` only runs what the project already has and
 * downloads nothing. The screen leaves out commands whose program is not on this computer.
 */
export const MARKETPLACE_PLUGINS: MarketplacePluginItem[] = [
  // Code Quality
  {
    id: 'mkt-pre-lint',
    name: 'TypeScript Typecheck',
    trigger: '/typecheck',
    hookType: 'Pre-Prompt Command',
    command: 'npx --no -- tsc --noEmit',
    description: 'Runs TypeScript compiler checks before executing multi-file refactors.',
    category: 'Code Quality',
  },
  {
    id: 'mkt-biome-lint',
    name: 'Biome Format & Lint',
    trigger: '/biome-lint',
    hookType: 'Post-Response Command',
    command: 'npx --no -- biome check --write .',
    description: 'Auto-formats and lints modified files deterministically after agent edits.',
    category: 'Code Quality',
  },
  {
    id: 'mkt-prettier-format',
    name: 'Prettier Auto-Formatter',
    trigger: '/prettier-format',
    hookType: 'Post-Response Command',
    command: 'npx --no -- prettier --write .',
    description: 'Enforces consistent code formatting across JS/TS/CSS/JSON after edits.',
    category: 'Code Quality',
  },
  {
    id: 'mkt-rust-clippy',
    name: 'Rust Clippy Lint',
    trigger: '/pre-prompt-lint',
    hookType: 'Pre-Prompt Command',
    command: 'cargo clippy --message-format=short -- -D warnings',
    description: 'Runs strict Rust Clippy diagnostics before prompting the agent on Cargo crates.',
    category: 'Code Quality',
  },
  {
    id: 'mkt-eslint-fix',
    name: 'ESLint Auto-Fix',
    trigger: '/eslint-fix',
    hookType: 'Post-Response Command',
    command: 'npx --no -- eslint . --fix',
    description: 'Automatically fixes lint warnings and unused imports after code generation.',
    category: 'Code Quality',
  },
  {
    id: 'mkt-refactor',
    name: 'AST Refactor Assistant',
    trigger: '/refactor',
    hookType: 'System Addon',
    command: 'Identify duplicated logic, extract clean helpers, and preserve existing behavior.',
    description: 'Guides the active agent to keep functions small, clean, and DRY.',
    category: 'Code Quality',
  },

  // Testing & Debug
  {
    id: 'mkt-test-runner',
    name: 'Auto Test Runner',
    trigger: '/test-runner',
    hookType: 'Post-Response Command',
    command: 'npm test',
    description: 'Runs the project test suite automatically after code edits to catch regressions.',
    category: 'Testing & Debug',
  },
  {
    id: 'mkt-playwright-e2e',
    name: 'Playwright Browser E2E',
    trigger: '/playwright-e2e',
    hookType: 'Post-Response Command',
    command: 'npx --no -- playwright test',
    description: 'Drives headless Chromium via Playwright to verify UI flows and catch console errors.',
    category: 'Testing & Debug',
  },
  {
    id: 'mkt-perf-audit',
    name: 'Bundle & Build Audit',
    trigger: '/perf-audit',
    hookType: 'Post-Response Command',
    command: 'npm run build',
    description: 'Verifies production bundle size and checks for build warnings after UI changes.',
    category: 'Testing & Debug',
  },
  {
    id: 'mkt-debug-trace',
    name: 'Breakpoint Debug Helper',
    trigger: '/debug-trace',
    hookType: 'System Addon',
    command: 'Isolate the failing stack trace, inspect state transitions, and add a regression test.',
    description: 'Structured root-cause debugging workflow inspired by claude-debugs-for-you.',
    category: 'Testing & Debug',
  },

  // Git & Docs
  {
    id: 'mkt-review',
    name: 'PR Code Reviewer',
    trigger: '/review',
    hookType: 'Pre-Prompt Command',
    command: 'git diff HEAD',
    description: 'Gives the AI everything that changed since the last commit.',
    category: 'Git & Docs',
  },
  {
    id: 'mkt-git-diff',
    name: 'Git Diff Context',
    trigger: '/git-diff',
    hookType: 'Pre-Prompt Command',
    command: 'git diff --stat',
    description: 'Attaches current modified file stats before sending your prompt to the routed agent.',
    category: 'Git & Docs',
  },
  {
    id: 'mkt-commit-msg',
    name: 'Conventional Commit Helper',
    trigger: '/commit-msg',
    hookType: 'System Addon',
    command: 'Draft a concise conventional commit message (feat/fix/chore) from current changes.',
    description: 'Generates clean, structured commit messages from your current git diff.',
    category: 'Git & Docs',
  },
  {
    id: 'mkt-pr-summary',
    name: 'GitHub PR Description',
    trigger: '/pr-summary',
    hookType: 'System Addon',
    command: 'Summarize branch commits into a GitHub PR title, summary, and test plan.',
    description: 'Writes ready-to-paste pull request descriptions from branch history.',
    category: 'Git & Docs',
  },
  {
    id: 'mkt-docs-sync',
    name: 'Handover & Docs Sync',
    trigger: '/docs-sync',
    hookType: 'System Addon',
    command: 'Summarize changes and update HANDOVER.md with modified file paths and test status.',
    description: 'Keeps HANDOVER.md and project documentation synced after major feature work.',
    category: 'Git & Docs',
  },
  {
    id: 'mkt-changelog',
    name: 'Release Changelog Builder',
    trigger: '/changelog',
    hookType: 'Pre-Prompt Command',
    command: 'git log -n 20 --oneline',
    description: 'Turns recent git commits into categorized release notes.',
    category: 'Git & Docs',
  },

  // Security
  {
    id: 'mkt-security-audit',
    name: 'Security & Secret Scan',
    trigger: '/security-audit',
    hookType: 'Post-Response Command',
    command: 'git grep -nIE "sk-[A-Za-z0-9]{16}|AIza[A-Za-z0-9_-]{20}|BEGIN [A-Z ]*PRIVATE KEY"',
    description: 'Searches the files in git for text that looks like a key. "Ended with code 1" means nothing was found.',
    category: 'Security',
  },
  {
    id: 'mkt-agento-patronum',
    name: 'Agento Patronum Guard',
    trigger: '/env-guard',
    hookType: 'System Addon',
    command: 'Never read, print, or modify .env, SSH keys, AWS credentials, or kubeconfig files.',
    description: 'Protects sensitive local credentials and dotfiles from accidental exposure.',
    category: 'Security',
  },
  {
    id: 'mkt-dep-audit',
    name: 'Dependency Vulnerability Audit',
    trigger: '/dep-audit',
    hookType: 'Post-Response Command',
    command: 'npm audit --audit-level=high',
    description: 'Checks installed npm packages for high/critical vulnerabilities after dependency updates.',
    category: 'Security',
  },

  // Planning & Agents
  {
    id: 'mkt-plan',
    name: 'Architecture Planner',
    trigger: '/plan',
    hookType: 'System Addon',
    command: 'Outline a step-by-step architectural plan and target files before editing any code.',
    description: 'Forces structured planning before touching files on complex tasks.',
    category: 'Planning & Agents',
  },
  {
    id: 'mkt-bugfix',
    name: 'Focused Bugfix Workflow',
    trigger: '/bugfix',
    hookType: 'System Addon',
    command: 'Reproduce the bug, identify root cause, apply minimal fix, and verify with tests.',
    description: 'End-to-end bug resolution workflow without unrelated refactoring.',
    category: 'Planning & Agents',
  },
  {
    id: 'mkt-pro-workflow',
    name: 'Pro Multi-Agent Wrap-Up',
    trigger: '/pro-wrapup',
    hookType: 'System Addon',
    command: 'Verify build/tests, list changed files, and write a concise verification summary.',
    description: 'Automated task wrap-up ritual inspired by rohitg00/pro-workflow.',
    category: 'Planning & Agents',
  },
  {
    id: 'mkt-human-checkpoint',
    name: 'Human-in-the-Loop Gate',
    trigger: '/checkpoint',
    hookType: 'System Addon',
    command: 'Pause and ask for user confirmation before destructive file or database operations.',
    description: 'Adds explicit approval checkpoints inspired by user-feedback-mcp.',
    category: 'Planning & Agents',
  },

  // Cloud & Tools
  {
    id: 'mkt-docker',
    name: 'Docker Compose Inspector',
    trigger: '/docker-check',
    hookType: 'Pre-Prompt Command',
    command: 'docker ps --format "table {{.Names}}\\t{{.Status}}"',
    description: 'Attaches running container status before debugging backend or DB services.',
    category: 'Cloud & Tools',
  },
];
