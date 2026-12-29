import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNTS_ENTRY, OPENAI_ENTRY, dropOldKey, eraseOldKeys, findOldKeys, moveOldKeys } from '../src/core/oldKeys';
import { load, sandbox } from './standIn';

const { createKeyStore, cleanOldStateFile, electronCrypto, withoutKeys } = load('../electron/keys.cjs');

let box: ReturnType<typeof sandbox>;
beforeEach(() => {
  box = sandbox();
});
afterEach(() => box.clean());

const flip = (b: Buffer) => Buffer.from(b.map((x) => x ^ 0x5a));
const crypto = {
  available: async () => true,
  encrypt: async (t: string) => flip(Buffer.from(t)).toString('base64'),
  decrypt: async (t: string) => flip(Buffer.from(t, 'base64')).toString(),
};
const store = (c: object | null = crypto) => createKeyStore({ file: path.join(box.root, 'keys.json'), crypto: c });

function storage(entries: Record<string, string>) {
  const data = new Map(Object.entries(entries));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    all: () => [...data.values()].join('\n'),
  };
}

describe('the key store', () => {
  it('keeps a key encrypted and finds it again after a restart', async () => {
    expect(await store().set({ id: 'a', provider: 'openai', value: 'sk-secret' })).toEqual({ ok: true, kept: 'encrypted' });
    expect(fs.readFileSync(path.join(box.root, 'keys.json'), 'utf8')).not.toContain('sk-secret');
    expect(await store().get('a')).toEqual({ provider: 'openai', value: 'sk-secret' });
    expect(JSON.stringify(store().list())).toBe('[{"id":"a","provider":"openai","kept":"encrypted"}]');
    store().remove('a');
    expect(await store().get('a')).toBeNull();
  });

  it('writes nothing to disk when there is no encryption', async () => {
    const s = store({ ...crypto, available: async () => false });
    expect(await s.set({ id: 'a', provider: 'openai', value: 'sk-secret' })).toEqual({ ok: true, kept: 'session' });
    expect((await s.get('a')).value).toBe('sk-secret');
    expect(fs.existsSync(path.join(box.root, 'keys.json'))).toBe(false);
  });

  it('does not count the Linux stand-in password as encryption', async () => {
    const safe = { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'basic_text' };
    expect(await electronCrypto(safe, 'linux').available()).toBe(false);
    expect(await electronCrypto({ ...safe, getSelectedStorageBackend: () => 'gnome_libsecret' }, 'linux').available()).toBe(true);
    expect(await electronCrypto(safe, 'win32').available()).toBe(true);
  });
});

describe('the state file of version 1', () => {
  const old = { userName: 'A', accounts: [{ id: 'a', providerId: 'claude-cli', apiKey: 'sk-old' }] };
  const file = () => path.join(box.root, 'state.json');
  beforeEach(() => fs.writeFileSync(file(), JSON.stringify(old)));

  it('moves its keys and cleans the file', async () => {
    expect(await cleanOldStateFile(file(), store())).toEqual({ moved: 1, left: 0 });
    expect(await store().get('a')).toEqual({ provider: 'anthropic', value: 'sk-old' });
    expect(JSON.parse(fs.readFileSync(file(), 'utf8'))).toEqual({ userName: 'A', accounts: [{ id: 'a', providerId: 'claude-cli' }] });
  });

  it('leaves the file alone when a key cannot be stored safely', async () => {
    expect(await cleanOldStateFile(file(), store({ ...crypto, available: async () => false }))).toEqual({ moved: 0, left: 1 });
    expect(await cleanOldStateFile(file(), store({ ...crypto, decrypt: async () => 'something else' }))).toEqual({ moved: 0, left: 1 });
    expect(JSON.parse(fs.readFileSync(file(), 'utf8'))).toEqual(old);
  });

  it('removes keys at any depth from what is saved', () => {
    expect(withoutKeys({ a: [{ apiKey: 'x', b: { openAiKey: 'y', c: 1 } }] })).toEqual({ a: [{ b: { c: 1 } }] });
  });
});

describe('keys in the browser storage of version 1', () => {
  const accounts = [
    { id: 'a', providerId: 'openai-api', apiKey: 'sk-one' },
    { id: 'b', providerId: 'gemini-cli', apiKey: 'AI-two' },
    { id: 'c', providerId: 'agy-cli' },
  ];
  const old = (single = 'sk-one') => storage({ [ACCOUNTS_ENTRY]: JSON.stringify(accounts), [OPENAI_ENTRY]: single });
  const clean = accounts.map(({ id, providerId }) => ({ id, providerId }));

  it('moves every key and then erases both old places', async () => {
    const s = old();
    const saved: string[][] = [];
    const res = await moveOldKeys(s, async (...k) => {
      saved.push(k);
      return { ok: true, kept: 'encrypted' };
    });
    expect(res).toEqual({ moved: 2, left: [] });
    expect(saved).toEqual([['a', 'openai', 'sk-one'], ['b', 'gemini', 'AI-two']]);
    expect(s.all()).not.toMatch(/sk-one|AI-two/);
    expect(JSON.parse(s.getItem(ACCOUNTS_ENTRY)!)).toEqual(clean);
    expect(s.getItem(OPENAI_ENTRY)).toBeNull();
  });

  it.each([
    ['only one could be saved', async (id: string) => (id === 'a' ? { ok: true, kept: 'encrypted' as const } : { ok: false })],
    ['keys last only until the app closes', async () => ({ ok: true, kept: 'session' as const })],
    ['saving broke', async () => Promise.reject(new Error('x'))],
  ])('erases nothing when %s, until the user removes a key', async (_name, save) => {
    const s = old('sk-other');
    const res = await moveOldKeys(s, save);
    expect(res.left.map((k) => k.value)).toEqual(['sk-one', 'AI-two', 'sk-other']);
    expect(findOldKeys(s)).toEqual(res.left);
    dropOldKey(s, res.left[1]);
    expect(findOldKeys(s).map((k) => k.value)).toEqual(['sk-one', 'sk-other']);
    dropOldKey(s, res.left[2]);
    expect(findOldKeys(s).map((k) => k.value)).toEqual(['sk-one']);
    eraseOldKeys(s);
    expect(s.all()).not.toMatch(/sk-one|AI-two|sk-other/);
  });

  it('copes with a damaged list', () => {
    expect(findOldKeys(storage({ [ACCOUNTS_ENTRY]: '{broken' }))).toEqual([]);
  });
});
