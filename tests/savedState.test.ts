import fs from 'fs';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_AGENTS } from '../src/data/mockData';
import { STATE_ENTRY, VERSION, agentPrefs, agentsWith, cleanState, eraseVersion1, fromVersion1, loadFromStorage } from '../src/core/savedState';
import { load, sandbox } from './standIn';

const { createStateStore, VERSION: FILE_VERSION } = load('../electron/stateFile.cjs');

function storage(entries: Record<string, string> = {}) {
  const data = new Map(Object.entries(entries));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k), data };
}
const old = () =>
  storage({
    smart_ai_user_name: 'Sam', orchestrator_theme: 'light', smart_ai_cooldown_sec: '45', smart_ai_active_folder: '/work',
    smart_ai_accounts_v2: JSON.stringify([{ id: 'acct-1', label: 'mine', providerId: 'openai-api', tier: 'FREE', isReal: true, apiKey: 'sk-secret', authStatus: 'Cooldown' }, { id: 'made-up' }]),
    smart_ai_pinned_projects: '["site"]',
    smart_ai_chat_threads: JSON.stringify([{ id: 't1', title: 'Hi', project: 'p', folderPath: '', messages: [{ id: '1', role: 'user', content: 'q' }, { id: '2', role: 'assistant', content: '⚠️ no answer' }] }]),
  });

describe('the change from version 1', () => {
  it('takes everything over but no key', () => {
    const s = fromVersion1(old());
    expect(s.settings).toMatchObject({ userName: 'Sam', theme: 'light', waitSec: 45, folder: '/work', mayEdit: false, allowPaid: false });
    expect(s.accounts).toMatchObject([{ id: 'acct-1', tier: 'PAID', authStatus: 'Authenticated' }]);
    expect(s.pinned).toEqual(['site']);
    expect(s.chats[0].messages).toMatchObject([{ content: 'q', at: 0 }, { failed: true }]);
    expect(s.activeChatId).toBe('t1');
    expect(JSON.stringify(s)).not.toContain('sk-secret');
  });

  it('leaves the account list, which may hold keys that still have to be moved', () => {
    const s = old();
    eraseVersion1(s);
    expect([...s.data.keys()]).toEqual(['smart_ai_accounts_v2']);
  });

  it('starts from nothing without trouble', () => {
    expect(fromVersion1(storage(), 'Kim')).toMatchObject({ version: VERSION, settings: { userName: 'Kim', mode: 'LIVE' }, chats: [], activeChatId: null });
  });

  it('shows the first-run screen only to somebody who never used the app', () => {
    expect(fromVersion1(storage()).settings).toMatchObject({ setupDone: false, userName: '' });
    expect(fromVersion1(old()).settings.setupDone).toBe(true);
    expect(fromVersion1(storage({ smart_ai_accounts_v2: '[]' })).settings.setupDone).toBe(true);
    expect(fromVersion1(storage(), 'Kim').settings.setupDone).toBe(true);
    // A state from before this flag, and one that could not be read
    expect(cleanState({ version: 2, settings: { userName: 'Sam' } }).settings).toMatchObject({ setupDone: true, userName: 'Sam' });
    expect(cleanState(null).settings.setupDone).toBe(true);
    // Closed in the middle of it
    expect(cleanState({ version: 2, settings: { setupDone: false } }).settings.setupDone).toBe(false);
  });
});

describe('a state that is not as it should be', () => {
  it('loses only the damaged parts', () => {
    const s = cleanState({ version: 2, settings: { policy: 'made up', waitSec: -5, timeoutSec: 'x', mayEdit: 'yes' }, chats: [{ id: 'a', messages: 'no' }, { id: 'b', messages: [null, { role: 'user', content: 'ok' }] }], runs: 'no', agents: null });
    expect(s.settings).toMatchObject({ policy: 'CLI-First (Highest Quota Left)', waitSec: 10, timeoutSec: 600, mayEdit: false });
    expect(s.chats).toMatchObject([{ id: 'b', messages: [{ content: 'ok' }] }]);
    expect(s.runs).toEqual([]);
  });
  it('does not show a task as running after a restart', () => {
    expect(cleanState({ tasks: [{ id: 'a', prompt: 'x', status: 'Running' }] }).tasks[0]).toMatchObject({ status: 'Stopped', errorReason: expect.any(String) });
  });
  it('keeps what the user set for an AI', () => {
    const agents = INITIAL_AGENTS.map((a) => (a.id === 'claude-cli' ? { ...a, enabled: false, model: 'm', activeAccountId: '', limitedUntil: 5 } : a));
    const again = agentsWith(JSON.parse(JSON.stringify(agentPrefs(agents)))).find((a) => a.id === 'claude-cli');
    expect(again).toMatchObject({ enabled: false, model: 'm', activeAccountId: '', limitedUntil: 5 });
    expect(agentsWith({ 'claude-cli': 'broken' as any })).toHaveLength(INITIAL_AGENTS.length);
  });
});

describe('the browser storage', () => {
  it('sets a damaged entry aside and leaves a newer one alone', () => {
    const broken = storage({ [STATE_ENTRY]: '{broken' });
    expect(loadFromStorage(broken, 7)).toMatchObject({ state: null, problem: expect.any(String) });
    expect([...broken.data]).toEqual([[`${STATE_ENTRY}_damaged_7`, '{broken']]);
    const newer = storage({ [STATE_ENTRY]: '{"version":99}' });
    expect(loadFromStorage(newer)).toMatchObject({ locked: true });
    expect(newer.data.get(STATE_ENTRY)).toBe('{"version":99}');
  });
});

describe('the file of the desktop app', () => {
  let box: ReturnType<typeof sandbox>;
  beforeEach(() => void (box = sandbox()));
  afterEach(() => box.clean());
  const file = () => path.join(box.root, 'state.json');
  const store = () => createStateStore({ file: file(), oldFile: path.join(box.root, 'old.json'), now: () => 7 });

  it('saves, loads, and never writes a key', () => {
    expect(FILE_VERSION).toBe(VERSION);
    expect(store().save({ version: VERSION, accounts: [{ id: 'a', apiKey: 'sk-secret' }] })).toEqual({ ok: true });
    expect(fs.readFileSync(file(), 'utf8')).not.toContain('sk-secret');
    expect(store().load().state).toMatchObject({ version: VERSION, accounts: [{ id: 'a' }] });
  });
  it('takes only the name from the file of version 1', () => {
    fs.writeFileSync(path.join(box.root, 'old.json'), '{"userName":"Sam","accounts":[]}');
    expect(store().load()).toEqual({ state: null, oldUserName: 'Sam' });
  });
  it('sets a damaged file aside', () => {
    fs.writeFileSync(file(), '{broken');
    expect(store().load()).toMatchObject({ state: null, problem: expect.any(String) });
    expect(fs.readFileSync(`${file()}.7.damaged`, 'utf8')).toBe('{broken');
  });
  it('does not take a file it cannot open for a damaged one', () => {
    fs.mkdirSync(file()); // The simplest thing that is there and cannot be read, on every system
    expect(() => store().load()).toThrow();
    expect(fs.readdirSync(box.root).filter((f) => f.startsWith('state'))).toEqual(['state.json']);
  });
  it('does not touch the file of a newer version', () => {
    fs.writeFileSync(file(), '{"version":99}');
    const s = store();
    expect(s.load()).toMatchObject({ state: null, problem: expect.any(String), locked: true });
    expect(s.save({ version: VERSION })).toMatchObject({ ok: false });
    expect(fs.readFileSync(file(), 'utf8')).toBe('{"version":99}');
  });
});

describe('a state that the desktop app cannot give', () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it('stops the start, and saving works after a second try', async () => {
    const saveDiskState = vi.fn(async () => ({ ok: true }));
    const loadDiskState = vi.fn().mockResolvedValueOnce({ ok: false, error: 'EBUSY' }).mockResolvedValue({ state: { version: VERSION, settings: { userName: 'Sam' } } });
    vi.stubGlobal('window', { smartAi: { loadDiskState, saveDiskState } });
    vi.stubGlobal('localStorage', storage());
    const { loadState, storeState, canStore } = await import('../src/utils/realBridge');
    await expect(loadState()).rejects.toThrow('EBUSY');
    expect(saveDiskState).not.toHaveBeenCalled();
    const { state } = await loadState();
    expect(state.settings.userName).toBe('Sam');
    expect(canStore()).toBe(true);
    expect(await storeState(state)).toEqual({ ok: true });
  });
  it('is never written over when it is newer', async () => {
    const saveDiskState = vi.fn();
    vi.stubGlobal('window', { smartAi: { loadDiskState: async () => ({ state: null, problem: 'newer', locked: true }), saveDiskState } });
    vi.stubGlobal('localStorage', storage());
    const { loadState, storeState, canStore } = await import('../src/utils/realBridge');
    const { state, problem } = await loadState();
    expect([problem, state.settings.setupDone, canStore()]).toEqual(['newer', true, false]);
    expect(await storeState(state)).toMatchObject({ ok: false });
    expect(saveDiskState).not.toHaveBeenCalled();
  });
});

describe('DEMO mode', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('asks nobody', async () => {
    const fetch = vi.fn();
    const smartAi = new Proxy({}, { get: () => fetch });
    vi.stubGlobal('window', { smartAi });
    vi.stubGlobal('fetch', fetch);
    const real = await import('../src/utils/realBridge');
    real.setDemo(true);
    const events: string[] = [];
    const res = await real.runAgent({ runId: 'r', agentId: 'claude-cli', messages: [{ role: 'user', content: 'My question' }], folderPath: '' } as any, (e) => events.push(e.type));
    expect(res).toMatchObject({ ok: true, output: expect.stringContaining('demo answer') });
    expect(events).toContain('delta');
    await real.fetchLiveUsage();
    await real.scanLocalEnvironment();
    expect(await real.verifyRealApiKey('openai', 'sk-x')).toMatchObject({ ok: false });
    await real.listModels('openai', 'a');
    await real.testRealOllama('http://localhost:11434');
    await real.triggerRealOAuth('claude-cli');
    expect(fetch).not.toHaveBeenCalled();
    real.setDemo(false);
  });
});
