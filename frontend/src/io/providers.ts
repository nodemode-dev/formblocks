import { call } from './api';

export interface Provider { id: string; kind: 'preset' | 'custom'; name: string; base_url: string; model: string; key_ref: string }
export interface Preset { id: string; name: string; base_url: string; local: boolean }
export interface KeyView { id: string; present: boolean; last4: string | null; kept: 'keychain' | 'file' | null; error: string | null }
export interface ProviderState { providers: { active: string; list: Provider[] }; assistant: { enabled: boolean }; keys: KeyView[]; presets: Preset[] }
export interface AssistantReply { text: string; steps: Array<{ tool: string; command: string; ok: boolean }>; provider: string; model: string }

const ASK_MS = 600_000;
const listeners = new Set<(s: ProviderState) => void>();

const told = (s: ProviderState): ProviderState => {
  for (const fn of listeners) fn(s);
  return s;
};

export const onProviders = (fn: (s: ProviderState) => void): void => { listeners.add(fn); };
export const loadProviders = async (): Promise<ProviderState> => told(await call<ProviderState>('GET', '/api/providers'));
export const saveProviders = async (patch: { providers?: ProviderState['providers']; assistant?: { enabled: boolean } }): Promise<ProviderState> => told(await call<ProviderState>('PUT', '/api/providers', patch));
export const setProviderKey = async (id: string, key: string): Promise<ProviderState> => told(await call<ProviderState>('POST', '/api/providers/key', { id, key }));
export const providerModels = async (id: string): Promise<string[]> => (await call<{ models: Array<{ id: string }> }>('GET', `/api/providers/models?id=${encodeURIComponent(id)}`)).models.map((m) => m.id);
export const askAssistant = (question: string): Promise<AssistantReply> => call<AssistantReply>('POST', '/api/assistant', { question }, ASK_MS);
