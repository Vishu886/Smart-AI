import { describe, expect, it } from 'vitest';
import { search } from '../src/core/search';
import { INITIAL_AGENTS, INITIAL_MCPS, INITIAL_PLUGINS } from '../src/data/mockData';

const chat = (id: string, title: string, content: string) => ({ id, title, project: '', folderPath: '', messages: [{ id: 'm', role: 'user', content, at: 0 }] }) as any;
const all = {
  agents: INITIAL_AGENTS,
  chats: [chat('c1', 'Garden plan', 'Where do the tomatoes go?'), ...Array.from({ length: 9 }, (_, i) => chat(`x${i}`, 'Same title', 'text'))],
  tasks: [{ id: 't1', title: 'Fix the login', prompt: 'Fix the login page of the garden shop' } as any],
  mcps: INITIAL_MCPS,
  plugins: INITIAL_PLUGINS,
};

describe('the search', () => {
  it('finds every kind of thing and knows where it is shown', () => {
    expect(search('garden', all).map((h) => [h.kind, h.id, h.view])).toEqual([['Chat', 'c1', 'chat'], ['Task', 't1', 'tasks']]);
    expect(search('@file', all)).toMatchObject([{ kind: 'Server', view: 'mcps' }]);
    expect(search('/security', all)).toMatchObject([{ kind: 'Plugin', view: 'plugins' }]);
    expect(search('Claude', all)[0]).toMatchObject({ kind: 'AI', view: 'accounts' });
  });
  it('wants all the words, in any order', () => {
    expect(search('tomatoes GARDEN', all)).toHaveLength(1);
    expect(search('tomatoes shop', all)).toEqual([]);
  });
  it('shows nothing for nothing, and not a hundred of one kind', () => {
    expect(search('  ', all)).toEqual([]);
    expect(search('same title', all)).toHaveLength(4);
  });
});
