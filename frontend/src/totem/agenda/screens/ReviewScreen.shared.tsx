import { useParams } from 'react-router-dom';
import { useTotemRuntime } from '@/totem/base/contexts/TotemRuntimeContext';
import { useMemo } from 'react';

export function useBase() {
  const { slug } = useParams();
  const { companyId, totemSlug } = useTotemRuntime();

  return useMemo(() => {
    return slug ? ({ kind: 'public', slug } as const) : ({ kind: 'totem', companyId, totemSlug } as const);
  }, [companyId, slug, totemSlug]);
}
