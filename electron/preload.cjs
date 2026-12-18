const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('smartAi', {
  isElectron: true,
  scanLocalEnv: () => ipcRenderer.invoke('scan-local-env'),
  verifyApiKey: (payload) => ipcRenderer.invoke('verify-api-key', payload),
  testOllama: (url) => ipcRenderer.invoke('test-ollama', url),
  triggerCliLogin: (providerId) => ipcRenderer.invoke('trigger-cli-login', providerId),
  runAgentPrompt: (payload) => ipcRenderer.invoke('run-agent-prompt', payload),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  loadDiskState: () => ipcRenderer.invoke('load-disk-state'),
  saveDiskState: (data) => ipcRenderer.invoke('save-disk-state', data),
});
