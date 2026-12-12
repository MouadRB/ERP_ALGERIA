'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

export const useRapportsInventaire = (period = '30d', enabled = true) =>
  useQuery({
    queryKey: ['rapports', 'inventaire', { period }],
    queryFn:  () => fetchBFF<{ data: any }>('/bff/rapports/inventaire', { params: { period } }),
    enabled,
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
