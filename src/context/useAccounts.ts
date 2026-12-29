import { useEffect, useMemo, useRef, useState } from 'react';
import type { AIAgent, AgentAccount } from '../types/orchestrator';
import { Found, statusOf } from '../core/agentStatus';
import { demoAgents } from '../core/demo';
import { OldKey, dropOldKey, eraseOldKeys, findOldKeys, moveOldKeys, providerOfAgent, OPENAI_ACCOUNT } from '../core/oldKeys';
import { accountFor, isLimited, limitsOf } from '../core/routing';
import { SavedState, Settings, agentsWith, isToolSignIn } from '../core/savedState';
import {
  LocalEnvScanResult,
  RunResult,
  eraseSavedStateKeys,
  fetchKeysInfo,
  fetchLiveUsage,
  removeApiKey,
  saveApiKey,
  scanLocalEnvironment,
  testRealOllama,
  triggerRealOAuth,
  verifyRealApiKey,
  verifySavedKey,
} from '../utils/realBridge';

/** What can be connected with a key. `agentId` is the AI that uses it. */
export const KEY_PROVIDERS = [
  { agentId: 'openai-api', name: 'OpenAI API' },
  { agentId: 'claude-api', name: 'Claude API' },
  { agentId: 'gemini-cli', name: 'Gemini API' },
] as const;

const nothingFound: Found = { ollama: false, signedOut: new Set() };

export function useAccounts(
  initial: Pick<SavedState, 'agents' | 'accounts'>,
  settings: Settings,
  update: (patch: Partial<Settings>) => void,
  showToast: (msg: string) => void,
  onScan: (scan: LocalEnvScanResult) => void
) {
  const [rawAgents, setAgents] = useState<AIAgent[]>(() => agentsWith(initial.agents));
  // Which keys are really there is asked from the key store below.
  const [accounts, setAccounts] = useState<AgentAccount[]>(() => initial.accounts.map((a) => ({ ...a, hasKey: false })));
  const [found, setFound] = useState<Found>(nothingFound);
  const [allowedFolders, setAllowedFolders] = useState<string[]>([]);
  const [now, setNow] = useState(Date.now);
  const oldKeys = useRef<OldKey[]>([]);
  const [oldKeysLeft, setOldKeysLeft] = useState(0);
  const isDemo = settings.mode === 'DEMO';

  // The clock only runs while somebody waits for a limit.
  const waiting = rawAgents.some((a) => isLimited(a, now));
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  const agents = useMemo(
    () => (isDemo ? demoAgents(rawAgents) : rawAgents.map((a) => ({ ...a, status: statusOf(a, accounts, found, now) }))),
    [isDemo, rawAgents, accounts, found, now]
  );

  const patchAgent = (id: string, patch: Partial<AIAgent>) => setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));

  /** Something about the sign-in changed, so what we knew about it no longer counts. The next run finds out. */
  const tryAgain = (agentId: string) => setFound((f) => ({ ...f, signedOut: without(f.signedOut, agentId) }));
  /** A limit and a model belong to one account. */
  const switchAccount = (activeAccountId: string | undefined) => ({ activeAccountId, model: undefined, limitedUntil: undefined, limitTimeKnown: undefined });

  /* Keys */

  const loadKeys = async () => {
    if (!(await fetchKeysInfo())) return;
    const hadOpenAi = findOldKeys(localStorage).some((k) => k.id === OPENAI_ACCOUNT);
    const { moved, left } = await moveOldKeys(localStorage, saveApiKey);
    oldKeys.current = left;
    const info = await fetchKeysInfo();
    if (!info) return;
    const saved = new Set(info.keys.map((k) => k.id));
    setAccounts((prev) => {
      const all = hadOpenAi && saved.has(OPENAI_ACCOUNT) && !prev.some((a) => a.id === OPENAI_ACCOUNT) ? [...prev, keyAccount(OPENAI_ACCOUNT, 'openai-api', 'OpenAI API')] : prev;
      // A key that was only kept until the app closed has to be entered again.
      return all.map((a) => (isToolSignIn(a) ? a : { ...a, hasKey: saved.has(a.id), authStatus: saved.has(a.id) ? 'Authenticated' : 'Expired' }));
    });
    setOldKeysLeft(Math.max(left.length, info.oldKeysLeft));
    if (moved) showToast(`${moved} API key${moved > 1 ? 's are' : ' is'} now stored encrypted`);
  };

  const forgetOldKeys = async () => {
    const res = await eraseSavedStateKeys();
    if (!res.ok) return showToast(`The old keys could not be erased: ${res.error}`);
    oldKeys.current = [];
    eraseOldKeys(localStorage);
    setOldKeysLeft(0);
    showToast('The old plain-text keys are erased');
  };

  const dropOld = (match: (k: OldKey) => boolean) => {
    const gone = oldKeys.current.filter(match);
    gone.forEach((k) => dropOldKey(localStorage, k));
    oldKeys.current = oldKeys.current.filter((k) => !match(k));
    setOldKeysLeft((n) => Math.max(0, n - gone.length));
  };

  const keyAccount = (id: string, agentId: string, label: string): AgentAccount => ({
    id,
    label,
    emailOrHandle: 'API key',
    providerId: agentId,
    providerName: KEY_PROVIDERS.find((p) => p.agentId === agentId)?.name ?? agentId,
    tier: 'PAID',
    authStatus: 'Authenticated',
    hasKey: true,
    isReal: true,
  });

  /** Checks a key with its provider, saves it and starts using it. */
  const addKey = async (agentId: string, label: string, apiKey: string): Promise<boolean> => {
    const provider = providerOfAgent(agentId);
    const check = await verifyRealApiKey(provider, apiKey);
    if (!check.ok) {
      showToast(`The key was not accepted: ${check.error}`);
      return false;
    }
    const id = `acct-${Date.now()}`;
    const saved = await saveApiKey(id, provider, apiKey);
    if (!saved.ok) {
      showToast(`The key works but could not be saved: ${saved.error}`);
      return false;
    }
    setAccounts((prev) => [...prev, keyAccount(id, agentId, label.trim() || 'API key')]);
    tryAgain(agentId);
    patchAgent(agentId, { ...switchAccount(id), enabled: true });
    showToast(saved.kept === 'encrypted' ? `Key saved (${check.count} models available)` : 'The key works. It is kept only until you close the app.');
    return true;
  };

  const removeAccount = (id: string) => {
    const target = accounts.find((a) => a.id === id);
    if (!target) return;
    if (target.hasKey) removeApiKey(id);
    dropOld((k) => k.id === id);
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    setAgents((prev) => prev.map((a) => (a.id === target.providerId && accountFor(a, accounts)?.id === id ? { ...a, ...switchAccount(undefined) } : a)));
    tryAgain(target.providerId);
    showToast(`Removed ${target.label}`);
  };

  const testAccount = async (id: string) => {
    const target = accounts.find((a) => a.id === id);
    if (!target) return;
    if (!target.hasKey) return showToast(`${target.label} is the sign-in of the tool itself. It is checked when you send something.`);
    const res = await verifySavedKey(id);
    if (res.ok) tryAgain(target.providerId);
    showToast(res.ok ? `${target.label} works (${res.count} models)` : `${target.label} does not work: ${res.error}`);
  };

  /* Tools on this computer */

  const lookForTools = async (): Promise<true | void> => {
    if (isDemo) return showToast('DEMO mode does not look at this computer');
    const scan = await scanLocalEnvironment();
    if (!scan) return showToast('Open the desktop app, or start this page with "npm run dev"');
    const ollama = await testRealOllama(settings.ollamaUrl);
    setAllowedFolders(scan.allowedFolders ?? []);
    if (scan.workspacePath && !settings.folder) update({ folder: scan.workspacePath });
    setFound({ binaries: scan.binaries, ollama: ollama.ok, signedOut: new Set() });

    const { configs } = scan;
    setAgents((prev) =>
      prev.map((a) => {
        if (a.id === 'ollama-local') return { ...a, description: ollama.ok ? `Local LLM • ${ollama.models?.slice(0, 2).join(', ') || 'no model installed'}` : `Not running at ${settings.ollamaUrl}` };
        if (a.id === 'agy-cli' || a.id === 'gemini-cli') return { ...a, planLabel: configs.agyPlan };
        if (a.id === 'claude-cli') return { ...a, planLabel: configs.claudePlan };
        return a;
      })
    );
    const signedIn: AgentAccount[] = [
      { handle: configs.googleAccount, id: 'agy-cli', name: 'Antigravity', plan: configs.agyPlan },
      { handle: configs.claudeAccount, id: 'claude-cli', name: 'Claude Code', plan: configs.claudePlan },
    ].flatMap(({ handle, id, name, plan }) =>
      handle
        ? [{ id: `acct-tool-${id}`, label: handle, emailOrHandle: handle, providerId: id, providerName: name, tier: 'FREE' as const, planLabel: plan, authStatus: 'Authenticated' as const, isReal: true }]
        : []
    );
    // A tool has one sign-in at a time, so what it reports now replaces what it reported before.
    setAccounts((prev) => [...signedIn, ...prev.filter((a) => !isToolSignIn(a))]);
    onScan(scan);
    await refreshUsage();
    return true;
  };
  const syncLocalEnvironment = async () => {
    if (await lookForTools()) showToast('Looked for your AI tools and sign-ins');
  };

  const testOllama = async (url: string) => {
    update({ ollamaUrl: url });
    const res = await testRealOllama(url);
    setFound((f) => ({ ...f, ollama: res.ok }));
    if (res.ok) patchAgent('ollama-local', { description: `Local LLM • ${res.models?.slice(0, 2).join(', ') || 'no model installed'}` });
    showToast(res.ok ? `Connected to Ollama (${res.models?.length ?? 0} models)` : `Ollama cannot be reached: ${res.error}`);
    return res.ok;
  };

  const signIn = async (agentId: string) => {
    const res = await triggerRealOAuth(agentId);
    if (res.ok) tryAgain(agentId);
    showToast(res.message);
  };

  /* Limits */

  const refreshUsage = async () => {
    const usage = await fetchLiveUsage();
    if (!usage?.ok) return;
    const { agy, claude } = usage;
    if (agy) {
      patchAgent('agy-cli', {
        usageIsEstimate: false,
        fiveHourLeftPct: agy.fiveHourRemainingPct ?? undefined,
        fiveHourResetIn: agy.fiveHourResetIn,
        fiveHourResetIso: agy.fiveHourResetIso,
        weeklyLeftPct: agy.weeklyRemainingPct ?? undefined,
        weeklyResetIn: agy.weeklyResetIn,
        weeklyResetIso: agy.weeklyResetIso,
      });
    }
    if (claude) {
      setAgents((prev) =>
        prev.map((a) =>
          // What Claude said itself in the last run is better than our own count.
          a.id !== 'claude-cli' || (!a.usageIsEstimate && limitsOf(a).length > 0)
            ? a
            : {
                ...a,
                usageIsEstimate: claude.estimated !== false,
                fiveHourLeftPct: claude.fiveHourRemainingPct,
                fiveHourResetIn: claude.fiveHourResetIn,
                fiveHourResetIso: claude.fiveHourResetIso,
                weeklyLeftPct: claude.weeklyRemainingPct,
                weeklyResetIn: claude.weeklyResetIn,
                weeklyResetIso: claude.weeklyResetIso,
              }
        )
      );
    }
  };

  /** Asks for fresh figures and ends the waiting times that were only our own guess. */
  const refreshLimits = async () => {
    if (isDemo) return showToast('DEMO mode has no limits');
    setAgents((prev) => prev.map((a) => (a.limitedUntil && !a.limitTimeKnown ? { ...a, limitedUntil: undefined } : a)));
    await refreshUsage();
    showToast('Usage is up to date');
  };

  const markLimited = (agentId: string, resetsAt?: number) => {
    const known = resetsAt !== undefined && resetsAt > Date.now();
    patchAgent(agentId, { limitedUntil: known ? resetsAt : Date.now() + settings.waitSec * 1000, limitTimeKnown: known });
    setNow(Date.now());
  };

  /** What a run told us about its AI */
  const learnFrom = (agentId: string, result: RunResult) => {
    if (result.reason === 'login') setFound((f) => ({ ...f, signedOut: new Set([...f.signedOut, agentId]) }));
    const limit = result.limit;
    if (limit?.usedPct === undefined || !limit.window) return;
    const iso = limit.resetsAt ? new Date(limit.resetsAt).toISOString() : null;
    const left = 100 - limit.usedPct;
    patchAgent(agentId, limit.window === '5h'
      ? { usageIsEstimate: false, fiveHourLeftPct: left, fiveHourResetIso: iso, weeklyLeftPct: undefined, weeklyResetIso: null }
      : { usageIsEstimate: false, weeklyLeftPct: left, weeklyResetIso: iso, fiveHourLeftPct: undefined, fiveHourResetIso: null });
  };

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return; // StrictMode runs this twice; the keys must be moved once
    started.current = true;
    loadKeys();
  }, []);
  // Also when DEMO mode ends: until then nothing was looked at.
  useEffect(() => {
    if (!isDemo) lookForTools();
  }, [isDemo]);

  return {
    agents,
    rawAgents,
    accounts,
    allowedFolders,
    oldKeysLeft,
    forgetOldKeys,
    addKey,
    removeAccount,
    testAccount,
    signIn,
    testOllama,
    syncLocalEnvironment,
    refreshUsage,
    refreshLimits,
    markLimited,
    learnFrom,
    toggleAgentEnabled: (id: string) => setAgents((prev) => prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))),
    setAgentActiveAccount: (agentId: string, accountId: string) => {
      tryAgain(agentId);
      patchAgent(agentId, switchAccount(accountId));
    },
    setAgentModel: (agentId: string, model: string) => patchAgent(agentId, { model: model.trim() || undefined }),
  };
}

const without = (set: ReadonlySet<string>, gone: string): Set<string> => new Set([...set].filter((x) => x !== gone));
