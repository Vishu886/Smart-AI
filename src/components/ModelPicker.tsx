import React, { useEffect, useState } from 'react';
import { useOrchestrator } from '../context/OrchestratorContext';
import { accountFor } from '../core/routing';
import { providerOfAgent } from '../core/oldKeys';
import type { AIAgent } from '../types/orchestrator';
import { listModels } from '../utils/realBridge';

/** A key or Ollama can be asked for its models. The tools do not all offer that, so there the name is typed. */
export const ModelPicker: React.FC<{ agent: AIAgent; onChange: (model: string) => void }> = ({ agent, onChange }) => {
  const { accounts, settings } = useOrchestrator();
  const isOllama = agent.id === 'ollama-local';
  const accountId = accountFor(agent, accounts)?.id;
  const canList = isOllama || Boolean(accountId);
  const [models, setModels] = useState<string[] | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setModels(null);
    setNote('');
  }, [accountId, settings.ollamaUrl]);

  const load = async () => {
    if (!canList || models) return;
    setNote('Asking for the models...');
    const res = await listModels(isOllama ? 'ollama' : providerOfAgent(agent.id), accountId, isOllama ? settings.ollamaUrl : undefined);
    setModels(res.ok ? (res.models ?? []) : null);
    setNote(res.ok ? `${res.models?.length ?? 0} models available` : `The models could not be listed: ${res.error}`);
  };

  const save = (input: HTMLInputElement) => {
    if (input.value.trim() !== (agent.model ?? '')) onChange(input.value);
  };

  return (
    <label className="block">
      <span className="block text-[11px] text-[var(--color-text-muted)] mb-1">Model</span>
      <input
        key={`${accountId}-${agent.model}`}
        defaultValue={agent.model ?? ''}
        list={`models-${agent.id}`}
        onFocus={load}
        onBlur={(e) => save(e.target)}
        onKeyDown={(e) => e.key === 'Enter' && save(e.currentTarget)}
        placeholder={isOllama ? 'First installed model' : canList || agent.tier === 'PAID' ? 'Usual model' : 'Usual model of the tool, or type a name'}
        aria-label={`Model for ${agent.id}`}
        className="w-full px-3 py-1.5 rounded-lg bg-[var(--color-input)] border border-[var(--color-border-hairline)] font-mono text-[12px] focus:border-[#8755F5] focus:outline-none"
      />
      <datalist id={`models-${agent.id}`}>
        {models?.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      {note && <span className="block text-[11px] text-[var(--color-text-muted)] mt-1">{note}</span>}
    </label>
  );
};
