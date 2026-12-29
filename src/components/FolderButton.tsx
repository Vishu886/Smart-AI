import React from 'react';
import { Folder } from 'lucide-react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { isElectronRuntime } from '../utils/realBridge';

/**
 * Picks the working folder. A browser never tells a page the full path of a folder, so there the choice is between
 * the folders the local server was started with.
 */
export const FolderButton: React.FC<{ label: string; className: string; icon?: boolean }> = ({ label, className, icon }) => {
  const { activeFolder, setActiveFolder, allowedFolders, showToast } = useOrchestrator();

  if (!isElectronRuntime()) {
    return (
      <select
        aria-label="Working folder"
        value={allowedFolders.includes(activeFolder) ? activeFolder : ''}
        onChange={(e) => setActiveFolder(e.target.value)}
        className={className}
      >
        <option value="">No folder</option>
        {allowedFolders.map((f) => (
          <option key={f} value={f}>
            {f}
          </option>
        ))}
      </select>
    );
  }

  const choose = async () => {
    const picked = await window.smartAi?.selectFolder();
    if (typeof picked !== 'string') return;
    setActiveFolder(picked);
    showToast(`Working folder: ${picked}`);
  };
  return (
    <button type="button" onClick={choose} className={className}>
      {icon && <Folder className="w-3.5 h-3.5" />}
      {label}
    </button>
  );
};
