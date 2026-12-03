import { useCallback, useEffect, useState } from 'react';
import type { WeeklyResponse } from '@/types/weekly';

export function useWeeklyStats() {
  const [data, setData] = useState<WeeklyResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/weekly');
      if (!res.ok) throw new Error('Não foi possível carregar as estatísticas semanais');
      setData((await res.json()) as WeeklyResponse);
    } catch (err) {
      console.error('Erro ao carregar weekly stats:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 5 * 60_000);
    return () => clearInterval(id);
  }, [load]);

  return { data, isLoading };
}
