const { contextBridge, ipcRenderer } = require('electron');

const call = (name) => (input) => ipcRenderer.invoke(name, input);

contextBridge.exposeInMainWorld('smartAi', {
  isElectron: true,
  scanLocalEnv: call('scan-local-env'),
  getLiveUsage: call('get-live-usage'),
  keysInfo: call('keys-info'),
  saveKey: call('save-key'),
  removeKey: call('remove-key'),
  eraseOldKeys: call('erase-old-keys'),
  verifyApiKey: call('verify-api-key'),
  listModels: call('list-models'),
  testOllama: call('test-ollama'),
  triggerCliLogin: call('trigger-cli-login'),
  runAgentStream: call('run-agent-stream'),
  stopRun: call('stop-run'),
  checkServer: call('check-server'),
  runCommand: call('run-command'),
  canRun: call('can-run'),
  onAgentStream: (cb) => {
    const handler = (_event, evt) => cb(evt);
    ipcRenderer.on('agent-stream-event', handler);
    return () => ipcRenderer.removeListener('agent-stream-event', handler);
  },
  saveHandover: call('save-handover'),
  selectFolder: call('select-folder'),
  loadDiskState: call('load-disk-state'),
  saveDiskState: call('save-disk-state'),
});
