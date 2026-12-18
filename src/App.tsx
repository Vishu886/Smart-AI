import React from 'react';
import { OrchestratorProvider, useOrchestrator } from './context/OrchestratorContext';
import { AppShell } from './components/AppShell';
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
      return <PluginsView />;
    case 'mcps':
      return <McpServersView />;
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

export function App() {
  return (
    <OrchestratorProvider>
      <AppShell>
        <ActiveViewRouter />
      </AppShell>
    </OrchestratorProvider>
  );
}

export default App;
