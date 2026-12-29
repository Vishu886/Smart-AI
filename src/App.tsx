import React from 'react';
import { OrchestratorProvider, useOrchestrator } from './context/OrchestratorContext';
import { AppShell } from './components/AppShell';
import { ToolTabs } from './components/ToolTabs';
import { ScreenGuard } from './components/Trouble';
import { SetupView } from './views/SetupView';
import { DashboardView } from './views/DashboardView';
import { TasksRoutingView } from './views/TasksRoutingView';
import { AccountsView } from './views/AccountsView';
import { PluginsView } from './views/PluginsView';
import { McpServersView } from './views/McpServersView';
import { ChatView } from './views/ChatView';
import { HistoryView, SettingsView } from './views/HistorySettingsView';
import { SpecSheetView } from './views/SpecSheetView';

const ActiveViewRouter: React.FC = () => {
  const { activeView } = useOrchestrator();

  switch (activeView) {
    case 'dashboard':
      return <DashboardView />;
    case 'tasks':
      return <TasksRoutingView />;
    case 'accounts':
      return <AccountsView />;
    case 'plugins':
      return <><ToolTabs /><PluginsView /></>;
    case 'mcps':
      return <><ToolTabs /><McpServersView /></>;
    case 'chat':
      return <ChatView />;
    case 'history':
      return <HistoryView />;
    case 'settings':
      return <SettingsView />;
    case 'spec':
      return <SpecSheetView />;
  }
};

const Screens: React.FC = () => {
  const { activeView, settings } = useOrchestrator();
  if (!settings.setupDone) return <SetupView />;
  return (
    <AppShell>
      <ScreenGuard key={activeView}>
        <ActiveViewRouter />
      </ScreenGuard>
    </AppShell>
  );
};

export function App() {
  return (
    <OrchestratorProvider>
      <Screens />
    </OrchestratorProvider>
  );
}

export default App;
