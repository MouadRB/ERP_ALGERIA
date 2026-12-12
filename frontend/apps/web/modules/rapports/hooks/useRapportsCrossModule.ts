'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

export const useRapportsCrossModule = (period = '30d', enabled = true) =>
  useQuery({
    queryKey: ['rapports', 'cross-module', { period }],
    queryFn:  () => fetchBFF<{ data: any }>('/bff/rapports/cross-module', { params: { period } }),
    enabled,
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
