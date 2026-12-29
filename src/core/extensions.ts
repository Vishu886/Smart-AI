/** What `@server` and `/plugin` in a message mean, and what is sent to the AI because of them. */
import type { ChatMessage, MCPServer, PluginHook } from '../types/orchestrator';
import type { CommandResult, ServerSpec } from '../utils/realBridge';

/** These tools can be given a server for one run. Antigravity only uses the ones in its own settings. */
export const SERVER_TOOLS = ['claude-cli', 'chatgpt-cli', 'gemini-cli'];
const OWNER: Record<string, string> = { claude: 'claude-cli', agy: 'agy-cli', gemini: 'gemini-cli' };
export const ownerOf = (m: MCPServer): string | undefined => OWNER[m.source];

/** Which AIs may use it: those the user ticked that are able to, and always the one it was found in. */
export const agentsFor = (m: MCPServer): string[] => {
  const owner = ownerOf(m);
  return [...new Set([...(owner ? [owner] : []), ...m.attachedAgents.filter((a) => SERVER_TOOLS.includes(a))])];
};

/** The words of a text that start with @ or /. A path like /home/me or an address me@web.de is not one. */
export function tokensIn(text: string): string[] {
  return [...new Set([...text.matchAll(/(?<![^\s([{"'])([@/][A-Za-z0-9][\w-]*)(?![\w/\\@]|\.\w)/g)].map((m) => m[1].toLowerCase()))];
}

export const cleanTrigger = (sign: '@' | '/', text: string): string =>
  sign + text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

const byTrigger = <T extends { trigger: string }>(list: T[], tokens: string[]): T[] =>
  tokens.flatMap((t) => list.find((x) => x.trigger.toLowerCase() === t) ?? []);

/** A plugin of another tool runs inside that tool. We cannot start it. */
export const isOurs = (p: PluginHook): boolean => p.source === 'orchestrator';

export interface Used {
  servers: MCPServer[];
  before: PluginHook[];
  after: PluginHook[];
  texts: PluginHook[];
}

/** `earlier` are the user's messages before this one: a server stays on for the rest of the chat. */
export function whatIsUsed(text: string, lists: { mcps: MCPServer[]; plugins: PluginHook[] }, earlier: string[] = []): Used | { problem: string } {
  const now = tokensIn(text);
  const off = [...byTrigger(lists.mcps, now), ...byTrigger(lists.plugins.filter(isOurs), now)].find((x) => !x.enabled);
  if (off) return { problem: `${off.trigger} is switched off. Switch it on, or take it out of the message.` };
  const servers = byTrigger(lists.mcps, [...new Set([...earlier.flatMap(tokensIn), ...now])]).filter((m) => m.enabled);
  const plugins = byTrigger(lists.plugins.filter(isOurs), now);
  const of = (type: PluginHook['hookType']) => plugins.filter((p) => p.hookType === type);
  return { servers, before: of('Pre-Prompt Command'), after: of('Post-Response Command'), texts: of('System Addon') };
}

/** What an AI must be able to do for this. undefined when anyone will do. */
export function needsOf(servers: MCPServer[]): { agents: string[]; what: string } | undefined {
  if (!servers.length) return undefined;
  return { agents: servers.map(agentsFor).reduce((a, b) => a.filter((x) => b.includes(x))), what: servers.map((s) => s.trigger).join(' and ') };
}

export function specOf(m: MCPServer): ServerSpec {
  const base = { id: m.id, key: m.trigger.slice(1).toLowerCase(), allTools: m.allTools };
  return m.source === 'orchestrator' || m.source === 'codex'
    ? { ...base, transport: m.transport, target: m.commandOrUrl, secrets: m.secretNames ?? [] }
    : { ...base, from: { source: m.source, key: m.name } };
}

export interface CommandRun {
  trigger: string;
  command: string;
  /** Missing when it did not end by itself */
  code?: number;
  output: string;
  error?: string;
}

export const commandRun = (p: PluginHook, res: CommandResult): CommandRun => ({
  trigger: p.trigger, command: p.command, code: res.ok ? res.code : undefined, output: res.output ?? '', error: res.ok ? undefined : res.error,
});

export const outcome = (r: CommandRun): string => (r.error ? r.error : r.code === 0 ? 'finished without an error' : `ended with code ${r.code}`);

/** A fence that the output itself cannot close */
export function fenced(text: string): string {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const fence = '`'.repeat(longest + 1);
  return `${fence}\n${text}\n${fence}`;
}
const report = (r: CommandRun) => `Output of \`${r.command}\` (${outcome(r)}):\n${r.output ? fenced(r.output) : '(it printed nothing)'}`;

/** The text that goes along with a message, kept with it so that the screen can show exactly what was sent. */
export function sentAlong(used: Pick<Used, 'texts' | 'servers'>, before: CommandRun[], since: CommandRun[] = []): string | undefined {
  const parts = [
    ...since.map((r) => `After your last answer this was run. ${report(r)}`),
    ...used.texts.map((p) => `${p.trigger} means: ${p.command}`),
    ...before.map((r) => `${r.trigger} was run for you just now. ${report(r)}`),
    ...(used.servers.length ? [`${used.servers.map((s) => s.trigger).join(', ')} ${used.servers.length > 1 ? 'are MCP servers' : 'is an MCP server'} whose tools you can use.`] : []),
  ];
  return parts.length ? `[Added by Smart AI]\n${parts.join('\n\n')}` : undefined;
}

/** What a message really said to the AI */
export const fullText = (m: Pick<ChatMessage, 'role' | 'content' | 'sentAlong'>): string => (m.role === 'user' && m.sentAlong ? `${m.content}\n\n${m.sentAlong}` : m.content);
