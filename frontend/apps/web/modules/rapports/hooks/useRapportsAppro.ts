'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

export const useRapportsAppro = (period = '30d', enabled = true) =>
  useQuery({
    queryKey: ['rapports', 'approvisionnement', { period }],
    queryFn:  () => fetchBFF<{ data: any }>('/bff/rapports/approvisionnement', { params: { period } }),
    enabled,
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
