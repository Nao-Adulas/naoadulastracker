import { useCallback, useEffect, useMemo, useState } from 'react';
import { estimateHoursPlayed, getTopGrinder, getTotalGames } from '@/lib/ranking';
import { fetchRanking, triggerRankingUpdate } from '@/services/rankingService';
import type { ProcessedPlayer } from '@/types/player';

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Erro de rede ao carregar o ranking.';
}

export function useRanking() {
  const [players, setPlayers] = useState<ProcessedPlayer[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadRanking = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setError(null);
    try {
      const data = await fetchRanking();
      setPlayers(data.players || []);
      setLastUpdated(data.updatedAt ? new Date(data.updatedAt) : null);
    } catch (err) {
      console.error('Erro ao carregar ranking:', err);
      if (!silent) {
        setPlayers([]);
        setError(toErrorMessage(err));
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  const updateRanking = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await triggerRankingUpdate();
      await loadRanking();
    } catch (err) {
      console.error('Erro ao atualizar ranking:', err);
      setError(toErrorMessage(err));
      setIsLoading(false);
    }
  }, [loadRanking]);

  useEffect(() => {
    loadRanking();

    // Mantém o banner "em partida" fresco sem recarregar a página.
    const id = setInterval(() => loadRanking(true), 60_000);
    return () => clearInterval(id);
  }, [loadRanking]);

  const topGrinder = useMemo(() => getTopGrinder(players), [players]);
  const grinderTotalGames = topGrinder ? getTotalGames(topGrinder) : 0;
  const grinderEstimatedHours = estimateHoursPlayed(grinderTotalGames);

  return {
    players,
    isLoading,
    lastUpdated,
    error,
    topGrinder,
    grinderTotalGames,
    grinderEstimatedHours,
    updateRanking,
  };
}
