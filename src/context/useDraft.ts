import { useEffect, useState } from 'react';

const drafts = new Map<string, string>();

/** Text that was typed but not sent. It is still there after a look at another screen, until the app closes. */
export function useDraft(name: string) {
  const [text, setText] = useState(() => drafts.get(name) ?? '');
  useEffect(() => void drafts.set(name, text), [name, text]);
  return [text, setText] as const;
}
