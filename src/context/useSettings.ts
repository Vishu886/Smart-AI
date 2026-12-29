import { useEffect, useLayoutEffect, useState } from 'react';
import type { AppMode, NavView } from '../types/orchestrator';
import type { Settings } from '../core/savedState';
import { applySavedTypography, applyTheme } from '../utils/customTheme';
import { setDemo } from '../utils/realBridge';

export function useSettings(initial: Settings, showToast: (msg: string) => void) {
  const [settings, setSettings] = useState(initial);
  const [activeView, setActiveView] = useState<NavView>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');

  const update = (patch: Partial<Settings>) => setSettings((prev) => ({ ...prev, ...patch }));

  const setMode = (mode: AppMode) => {
    setDemo(mode === 'DEMO');
    update({ mode });
    showToast(mode === 'LIVE' ? 'LIVE: your AIs answer' : 'DEMO: nothing leaves the app');
  };

  useEffect(applySavedTypography, []);
  // Before the first paint, or a light app would start with a dark flash.
  useLayoutEffect(() => applyTheme(settings.theme), [settings.theme]);

  return {
    settings,
    update,
    setMode,
    activeView,
    setActiveView,
    searchQuery,
    setSearchQuery,
    setUserName: (name: string) => {
      const userName = name.trim();
      if (userName === settings.userName) return;
      update({ userName });
      showToast(userName ? `AI will now call you "${userName}"` : 'AI will not use a name for you');
    },
  };
}
