const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('smartAi', {
  isElectron: true,
  scanLocalEnv: () => ipcRenderer.invoke('scan-local-env'),
  getLiveUsage: () => ipcRenderer.invoke('get-live-usage'),
  verifyApiKey: (payload) => ipcRenderer.invoke('verify-api-key', payload),
  testOllama: (url) => ipcRenderer.invoke('test-ollama', url),
  triggerCliLogin: (providerId, forceNew = false) => ipcRenderer.invoke('trigger-cli-login', { providerId, forceNew }),
  runAgentPrompt: (payload) => ipcRenderer.invoke('run-agent-prompt', payload),
  runAgentStream: (payload) => ipcRenderer.invoke('run-agent-stream', payload),
  onAgentStream: (cb) => {
    const handler = (_event, evt) => cb(evt);
    ipcRenderer.on('agent-stream-event', handler);
    return () => ipcRenderer.removeListener('agent-stream-event', handler);
  },
  saveHandover: (payload) => ipcRenderer.invoke('save-handover', payload),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  loadDiskState: () => ipcRenderer.invoke('load-disk-state'),
  saveDiskState: (data) => ipcRenderer.invoke('save-disk-state', data),
});
