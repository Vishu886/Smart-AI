import { ContentMode, TaskItem } from './types';

export interface PromptPreset {
  id: string;
  label: string;
  contentMode: ContentMode;
  prompt: string;
  roundTrips: number;
  historyTokens: number;
}

export interface WorkflowPreset {
  id: string;
  label: string;
  tasks: TaskItem[];
}

export const PROMPT_PRESETS: PromptPreset[] = [
  {
    id: 'auth-bug',
    label: 'Fix Auth Bug',
    contentMode: 'code',
    prompt:
      'Locate the JWT refresh race condition in src/auth/tokenManager.ts, add an atomic mutex around refreshSession(), and run the auth test suite.',
    roundTrips: 3,
    historyTokens: 1200,
  },
  {
    id: 'refactor-module',
    label: 'Refactor & Test Module',
    contentMode: 'mixed',
    prompt:
      'Extract shared validation helpers from UserForm.tsx and TeamForm.tsx into src/utils/validators.ts, preserve existing docstrings, and verify with vitest.',
    roundTrips: 4,
    historyTokens: 3500,
  },
  {
    id: 'long-session',
    label: 'Long Multi-Tool Debug',
    contentMode: 'code',
    prompt:
      'Trace why the production build fails under Electron file:// protocol, inspect vite.config.ts and electron/main.cjs, fix relative asset paths, and verify.',
    roundTrips: 6,
    historyTokens: 12500,
  },
];

export const WORKFLOW_PRESETS: WorkflowPreset[] = [
  {
    id: 'fix-auth-bug',
    label: 'Fix Auth Bug',
    tasks: [
      { id: 't1', title: 'Read tokenManager.ts', phase: 'read', dependsOn: [], userPriority: 1 },
      { id: 't2', title: 'Read auth.test.ts', phase: 'read', dependsOn: [], userPriority: 2 },
      { id: 't3', title: 'Add refresh mutex', phase: 'write', dependsOn: ['t1'], userPriority: 1 },
      { id: 't4', title: 'Run auth test suite', phase: 'verify', dependsOn: ['t3', 't2'], userPriority: 1 },
    ],
  },
  {
    id: 'refactor-module',
    label: 'Refactor & Test Module',
    tasks: [
      { id: 'r1', title: 'Confirm breaking API scope', phase: 'clarify', dependsOn: [], userPriority: 1 },
      { id: 'r2', title: 'Inspect UserForm.tsx', phase: 'read', dependsOn: ['r1'], userPriority: 1 },
      { id: 'r3', title: 'Inspect TeamForm.tsx', phase: 'read', dependsOn: ['r1'], userPriority: 2 },
      { id: 'r4', title: 'Extract validators.ts', phase: 'write', dependsOn: ['r2', 'r3'], userPriority: 1 },
      { id: 'r5', title: 'Run vitest & tsc', phase: 'verify', dependsOn: ['r4'], userPriority: 1 },
    ],
  },
];
