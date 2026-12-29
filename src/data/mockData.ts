import { AIAgent, MCPServer, PluginHook } from '../types/orchestrator';

// The status here only lasts until the first look at this computer, see src/core/agentStatus.ts
export const INITIAL_AGENTS: AIAgent[] = [
  {
    id: 'agy-cli',
    name: 'agy-cli',
    provider: 'Antigravity',
    description: 'Antigravity CLI • coding, planning',
    tier: 'LOCAL',
    status: 'NEEDS_LOGIN',
    enabled: true,
    skills: ['React', 'Tauri', 'Planning', 'TypeScript'],
  },
  {
    id: 'claude-cli',
    name: 'claude-cli',
    provider: 'Anthropic Claude Code',
    description: 'Anthropic Claude Code • coding, research',
    tier: 'FREE',
    status: 'NEEDS_LOGIN',
    enabled: true,
    skills: ['Rust', 'Async', 'Architecture', 'Refactor'],
  },
  {
    id: 'chatgpt-cli',
    name: 'chatgpt-cli',
    provider: 'OpenAI Codex CLI',
    description: 'OpenAI Codex CLI • coding, tool-use',
    tier: 'FREE',
    status: 'NEEDS_LOGIN',
    enabled: true,
    skills: ['Tool-Use', 'Python', 'CLI', 'Tests'],
  },
  {
    id: 'gemini-cli',
    name: 'gemini-cli',
    provider: 'Google Gemini CLI',
    description: 'Google Gemini CLI • research, writing',
    tier: 'FREE',
    status: 'NEEDS_LOGIN',
    enabled: true,
    skills: ['Audit', 'Docs', 'Research', 'Synthesis'],
  },
  {
    id: 'openai-api',
    name: 'openai-api',
    provider: 'OpenAI API',
    description: 'OpenAI API • paid fallback (add key in Accounts)',
    tier: 'PAID',
    status: 'NEEDS_LOGIN',
    enabled: true,
    skills: ['Fallback', 'Reasoning', 'Code'],
  },
  {
    id: 'claude-api',
    name: 'claude-api',
    provider: 'Anthropic API',
    description: 'Anthropic API • paid fallback (add key in Accounts)',
    tier: 'PAID',
    status: 'NEEDS_LOGIN',
    enabled: true,
    skills: ['Rust', 'Security', 'Long Context'],
  },
  {
    id: 'ollama-local',
    name: 'ollama-local',
    provider: 'Ollama Local',
    description: 'Local LLM • http://localhost:11434',
    tier: 'LOCAL',
    status: 'DISABLED',
    enabled: true,
    skills: ['Offline', 'Privacy', 'Drafts'],
  },
];

export const INITIAL_MCPS: MCPServer[] = [
  {
    id: 'mcp-fs',
    name: 'Workspace Filesystem',
    trigger: '@filesystem',
    transport: 'stdio',
    commandOrUrl: 'npx -y @modelcontextprotocol/server-filesystem "."',
    description: 'stdio • Current workspace',
    attachedAgents: ['agy-cli', 'claude-cli'],
    enabled: true,
    source: 'orchestrator',
    status: 'Disconnected',
  },
];

export const INITIAL_PLUGINS: PluginHook[] = [
  {
    id: 'plug-sec',
    name: 'Security Static Audit',
    trigger: '/security-audit',
    hookType: 'Post-Response Command',
    command: 'npm audit --audit-level=high',
    description: 'Runs static security checks on generated diffs.',
    targetAgents: ['claude-cli', 'agy-cli'],
    enabled: true,
    source: 'orchestrator',
  },
];
