/**
 * Version 1 kept API keys as plain text in the browser storage. This moves them into the encrypted store.
 * An old copy is erased only when every key is known to be safely stored; otherwise it stays, and the user is told.
 */
import type { KeyProvider } from '../utils/realBridge';

export const ACCOUNTS_ENTRY = 'smart_ai_accounts_v2';
export const OPENAI_ENTRY = 'smart_ai_openai_key';
export const OPENAI_ACCOUNT = 'acct-openai';

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;
type StoredAccount = { id: string; providerId?: string; apiKey?: string };
export type OldKey = { id: string; provider: KeyProvider; value: string };
type Save = (id: string, provider: KeyProvider, value: string) => Promise<{ ok: boolean; kept?: 'encrypted' | 'session' }>;

export const providerOfAgent = (agentId = ''): KeyProvider =>
  /claude/.test(agentId) ? 'anthropic' : /gemini|agy/.test(agentId) ? 'gemini' : 'openai';

function storedAccounts(storage: Storage): StoredAccount[] {
  try {
    const list = JSON.parse(storage.getItem(ACCOUNTS_ENTRY) || '[]');
    return Array.isArray(list) ? list.filter((a) => a && typeof a.id === 'string') : [];
  } catch {
    return [];
  }
}

export function findOldKeys(storage: Storage): OldKey[] {
  const accounts = storedAccounts(storage);
  const keys = accounts.flatMap((a) =>
    typeof a.apiKey === 'string' && a.apiKey.trim() ? [{ id: a.id, provider: providerOfAgent(a.providerId), value: a.apiKey.trim() }] : []
  );
  // The same key was usually stored twice: once with its account and once on its own.
  const single = storage.getItem(OPENAI_ENTRY)?.trim();
  if (single && !keys.some((k) => k.value === single)) keys.push({ id: OPENAI_ACCOUNT, provider: 'openai', value: single });
  return keys;
}

/** Writes the account list. While old keys have no safe place yet, they stay where they were instead of being lost. */
export function storeAccounts<T extends { id: string }>(storage: Storage, accounts: T[], oldKeys: OldKey[]): void {
  // The single OpenAI key still has its own entry, so it needs no second copy here.
  const left = new Map(oldKeys.filter((k) => k.id !== OPENAI_ACCOUNT).map((k) => [k.id, k.value]));
  storage.setItem(ACCOUNTS_ENTRY, JSON.stringify(accounts.map((a) => (left.has(a.id) ? { ...a, apiKey: left.get(a.id) } : a))));
}

export function eraseOldKeys(storage: Storage): void {
  const accounts = storedAccounts(storage);
  if (accounts.some((a) => 'apiKey' in a)) {
    storage.setItem(ACCOUNTS_ENTRY, JSON.stringify(accounts.map(({ apiKey: _gone, ...rest }) => rest)));
  }
  storage.removeItem(OPENAI_ENTRY);
}

/** `left` are the keys that still exist as plain text afterwards. */
export async function moveOldKeys(storage: Storage, save: Save): Promise<{ moved: number; left: OldKey[] }> {
  const keys = findOldKeys(storage);
  let safe = true;
  for (const k of keys) {
    const res = await save(k.id, k.provider, k.value).catch(() => ({ ok: false, kept: undefined }));
    if (!res.ok || res.kept !== 'encrypted') safe = false;
  }
  if (!safe) return { moved: 0, left: keys };
  eraseOldKeys(storage);
  return { moved: keys.length, left: [] };
}
