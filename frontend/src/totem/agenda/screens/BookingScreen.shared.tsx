import { useParams } from 'react-router-dom';
import { useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';
import { useMemo } from 'react';
import { Item, ServiceItem } from './BookingScreen.types';

export function useBase() {
  const { slug } = useParams();
  const { companyId, totemSlug } = useTotemRuntime();

  return useMemo(() => {
    return slug ? ({ kind: 'public', slug } as const) : ({ kind: 'totem', companyId, totemSlug } as const);
  }, [companyId, slug, totemSlug]);
}
export function normalizeItems(raw: unknown): Item[] {
  if (!Array.isArray(raw)) return [];
  const out: Item[] = [];
  for (const it of raw) {
    const key = String((it as any)?.key || (it as any)?.id || (it as any)?.slug || (it as any)?.code || '').trim();
    if (!key) continue;
    const label = String((it as any)?.label || (it as any)?.name || (it as any)?.title || key).trim();
    const photoUrl = String((it as any)?.photoUrl || (it as any)?.foto || (it as any)?.avatarUrl || '').trim();
    const services = Array.isArray((it as any)?.services)
      ? (it as any).services.map((s: any) => String(s || '').trim()).filter(Boolean)
      : undefined;
    if (out.some((x) => x.key === key)) continue;
    out.push({ key, label, services, photoUrl: photoUrl || null });
  }
  return out;
}
export function normalizeServiceItems(raw: unknown): ServiceItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ServiceItem[] = [];
  for (const it of raw) {
    const key = String((it as any)?.key || (it as any)?.id || (it as any)?.slug || (it as any)?.code || '').trim();
    if (!key) continue;
    const label = String((it as any)?.label || (it as any)?.name || (it as any)?.title || key).trim();
    const enabledProfessionalIds = Array.isArray((it as any)?.enabledProfessionalIds)
      ? (it as any).enabledProfessionalIds.map((p: any) => String(p || '').trim()).filter(Boolean)
      : Array.isArray((it as any)?.professionalIds)
        ? (it as any).professionalIds.map((p: any) => String(p || '').trim()).filter(Boolean)
        : undefined;
    const imageUrl = String((it as any)?.imageUrl || (it as any)?.imagemUrl || (it as any)?.photoUrl || '').trim();
    if (out.some((x) => x.key === key)) continue;
    out.push({ key, label, enabledProfessionalIds, imageUrl: imageUrl || null });
  }
  return out;
}
export function toIsoFromDatetimeLocal(value: string) {
  const v = String(value || '').trim();
  if (!v) return '';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}
