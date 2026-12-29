/** What an AI gets to know of a chat. */
import type { ChatMessage, ChatThread } from '../types/orchestrator';
import { fullText } from './extensions';

export interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

/** Longer chats lose their middle. The first message usually says what it is all about, so that one stays. */
export const MAX_CHARS = 400_000;

/** Leaves out our own error texts and everything made up in DEMO mode. */
export function historyFor(messages: ChatMessage[], maxChars = MAX_CHARS): Turn[] {
  const turns: Turn[] = [];
  for (const m of messages) {
    if (m.demo) continue;
    const said = m.role === 'assistant' && m.failed ? m.partial && `${m.partial}\n\n[This answer was cut off.]` : fullText(m);
    if (!said?.trim()) continue;
    const last = turns[turns.length - 1];
    // Two messages in a row from the same side happen when an answer failed. Some APIs refuse that.
    if (last?.role === m.role) last.content += `\n\n${said}`;
    else turns.push({ role: m.role, content: said });
  }
  const size = (list: Turn[]) => list.reduce((n, t) => n + t.content.length, 0);
  if (size(turns) <= maxChars || turns.length < 4) return turns;
  const [first, ...rest] = turns;
  while (rest.length > 1 && size([first, ...rest]) > maxChars) rest.shift();
  if (rest[0].role === 'assistant' && rest.length > 1) rest.shift();
  // Both are from the user now, so they become one turn.
  const [next, ...others] = rest;
  return [{ role: 'user', content: `${first.content}\n\n[Part of the conversation is left out here because it was too long.]\n\n${next.content}` }, ...others];
}

/** The tool's own memory of this chat, if it has heard every word of it. Otherwise the whole chat is sent again. */
export function sessionFor(thread: ChatThread, agentId: string, accountId: string, folderPath: string): string | undefined {
  const s = thread.session;
  const same = s && s.agentId === agentId && s.accountId === accountId && s.folderPath === folderPath;
  return same && s.upTo === thread.messages.length ? s.id : undefined;
}

/** The same request for the next AI, with what the one before it had already done. */
export function carryOn(turns: Turn[], from: string, partial: string | undefined, mayEdit: boolean): Turn[] {
  const last = turns[turns.length - 1];
  const note = [
    `[Note from Smart AI: ${from} started on this and reached its usage limit before it was done.`,
    partial?.trim() ? `This is what it had said so far:\n\n${partial.trim()}\n` : 'It had not said anything yet.',
    mayEdit ? 'Files in the folder may already be partly changed, so look at them first.' : '',
    'Go on from there and give the complete answer.]',
  ].filter(Boolean).join('\n');
  return [...turns.slice(0, -1), { ...last, content: `${last.content}\n\n${note}` }];
}
