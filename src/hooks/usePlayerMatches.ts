import { useRouter } from 'next/router';
import { useCallback, useRef, useState } from 'react';
import { fetchPlayerMatches, refreshPlayerMatches } from '@/services/matchesService';
import type { MatchSummary } from '@/types/match';
import type { ProcessedPlayer } from '@/types/player';

export type RankingScreen = 'home' | 'playerDetail';

interface SelectOptions {
  updateUrl?: boolean;
}

function toErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export function usePlayerMatches() {
  const router = useRouter();
  const [currentView, setCurrentView] = useState<RankingScreen>('home');
  const [selectedPlayer, setSelectedPlayer] = useState<ProcessedPlayer | null>(null);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [isLoadingMatches, setIsLoadingMatches] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

  // Guarda o puuid atual em ref para evitar requisições duplicadas/race
  // entre o clique e a sincronização da URL.
  const selectedPuuidRef = useRef<string | null>(null);

  const selectPlayer = useCallback(
    async (player: ProcessedPlayer, options?: SelectOptions) => {
      if (!player.puuid) return;

      if (selectedPuuidRef.current === player.puuid) {
        setCurrentView('playerDetail');
        return;
      }

      selectedPuuidRef.current = player.puuid;
      setSelectedPlayer(player);
      setCurrentView('playerDetail');
      setIsLoadingMatches(true);
      setRefreshError(null);
      setMatchesError(null);
      setExpandedMatchId(null);

      if (options?.updateUrl !== false) {
        void router.push(
          { pathname: '/', query: { puuid: player.puuid } },
          undefined,
          { shallow: true, scroll: false }
        );
      }

      try {
        const data = await fetchPlayerMatches(player.puuid);
        if (selectedPuuidRef.current !== player.puuid) return;
        setMatches(data.matches || []);
      } catch (err) {
        console.error('Erro ao buscar partidas:', err);
        if (selectedPuuidRef.current !== player.puuid) return;
        setMatches([]);
        setMatchesError(toErrorMessage(err, 'Não foi possível carregar o histórico'));
      } finally {
        if (selectedPuuidRef.current === player.puuid) {
          setIsLoadingMatches(false);
        }
      }
    },
    [router]
  );

  const refreshMatches = useCallback(async () => {
    if (!selectedPlayer?.puuid || isRefreshing) return;

    setIsRefreshing(true);
    setRefreshError(null);
    setMatchesError(null);

    try {
      const data = await refreshPlayerMatches(selectedPlayer.puuid);
      if (selectedPuuidRef.current !== selectedPlayer.puuid) return;
      setMatches(data.matches || []);
    } catch (err) {
      console.error('Erro ao atualizar partidas:', err);
      setRefreshError(toErrorMessage(err, 'Não foi possível atualizar o histórico'));
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedPlayer, isRefreshing]);

  const goHome = useCallback(
    (options?: SelectOptions) => {
      selectedPuuidRef.current = null;
      setCurrentView('home');
      setSelectedPlayer(null);
      setMatches([]);
      setExpandedMatchId(null);
      setRefreshError(null);
      setMatchesError(null);

      if (options?.updateUrl !== false && router.query.puuid) {
        void router.push('/', undefined, { shallow: true, scroll: false });
      }
    },
    [router]
  );

  const toggleExpand = useCallback((matchId: string) => {
    setExpandedMatchId((current) => (current === matchId ? null : matchId));
  }, []);

  return {
    currentView,
    selectedPlayer,
    matches,
    isLoadingMatches,
    isRefreshing,
    refreshError,
    matchesError,
    expandedMatchId,
    selectPlayer,
    refreshMatches,
    goHome,
    toggleExpand,
  };
}
