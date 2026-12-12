'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

export const useRapportsVentes = (period = '30d', enabled = true) =>
  useQuery({
    queryKey: ['rapports', 'ventes', { period }],
    queryFn:  () => fetchBFF<{ data: any }>('/bff/rapports/ventes', { params: { period } }),
    enabled,
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
