import { useEffect, useState } from 'react';
import type { AppMode, NavView } from '../types/orchestrator';
import type { Settings } from '../core/savedState';
import { applySavedCustomTheme } from '../utils/customTheme';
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

  useEffect(applySavedCustomTheme, []);
  useEffect(() => {
    document.documentElement.classList.toggle('light', settings.theme === 'light');
    document.documentElement.classList.toggle('dark', settings.theme !== 'light');
  }, [settings.theme]);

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
