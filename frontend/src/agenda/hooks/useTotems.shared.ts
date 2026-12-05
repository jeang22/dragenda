import { Totem } from './useTotems.types';

/**
 * Gera slug automático baseado no número de totens existentes
 */
export const generateAutoSlug = (existingTotems: Totem[]): string => {
  const totemNumbers = existingTotems
    .map(t => t.slug)
    .filter(slug => slug?.match(/^totem\d+$/))
    .map(slug => parseInt(slug!.replace('totem', ''), 10))
    .filter(n => !isNaN(n));
  
  const nextNumber = totemNumbers.length > 0 ? Math.max(...totemNumbers) + 1 : 1;
  return `totem${nextNumber}`;
};
