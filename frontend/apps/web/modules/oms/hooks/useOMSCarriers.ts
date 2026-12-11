'use client';

import { useQuery } from '@tanstack/react-query';
import { fetchBFF } from '@/lib/fetchBFF';

interface CarriersResponse {
  data: string[];
}

/** Carriers that can be assigned to an order in this deployment (enabled in the back end). */
export const useOMSCarriers = (enabled = true) =>
  useQuery({
    queryKey: ['oms', 'carriers'],
    queryFn: () => fetchBFF<CarriersResponse>('/bff/oms/carriers'),
    staleTime: 5 * 60_000,
    enabled,
  });
