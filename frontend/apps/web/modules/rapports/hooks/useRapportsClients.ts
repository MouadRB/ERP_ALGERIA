'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

export const useRapportsClients = (period = '30d', enabled = true) =>
  useQuery({
    queryKey: ['rapports', 'clients', { period }],
    queryFn:  () => fetchBFF<{ data: any }>('/bff/rapports/clients', { params: { period } }),
    enabled,
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
