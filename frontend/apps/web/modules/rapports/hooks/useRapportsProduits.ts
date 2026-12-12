'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

export const useRapportsProduits = (period = '30d', enabled = true) =>
  useQuery({
    queryKey: ['rapports', 'produits', { period }],
    queryFn:  () => fetchBFF<{ data: any }>('/bff/rapports/produits', { params: { period } }),
    enabled,
    staleTime: 5 * 60 * 1000,
    placeholderData: (prev) => prev,
  });
