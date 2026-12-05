import { GateMemoryState } from './TotemCompanyGateLayout.types';

export const gateMemory = new Map<string, GateMemoryState>();
export function getGateMemoryKey(companyId: string, slug: string, runtimeMode: string) {
  return `${companyId || 'company'}:${slug || 'totem'}:${runtimeMode}`;
}
