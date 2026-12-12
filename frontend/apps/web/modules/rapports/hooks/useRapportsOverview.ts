'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

export const useRapportsOverview = (period = '30d', enabled = true) =>
  useQuery({
    queryKey: ['rapports', 'overview', { period }],
    queryFn:  () => fetchBFF<{ data: any }>('/bff/rapports/overview', { params: { period } }),
    enabled,
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
