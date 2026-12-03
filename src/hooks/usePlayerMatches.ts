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
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [isLoadingMatches, setIsLoadingMatches] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [matchesError, setMatchesError] = useState<string | null>(null);
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

  // Guarda o puuid atual e o id da requisição para evitar race ao trocar de
  // jogador ou de página rapidamente.
  const selectedPuuidRef = useRef<string | null>(null);
  const requestRef = useRef(0);

  const loadPage = useCallback(async (puuid: string, nextPage: number) => {
    const requestId = ++requestRef.current;
    setIsLoadingMatches(true);
    setMatchesError(null);
    setExpandedMatchId(null);

    try {
      const data = await fetchPlayerMatches(puuid, undefined, nextPage);
      if (requestId !== requestRef.current || selectedPuuidRef.current !== puuid) return;

      setMatches(data.matches || []);
      setPage(data.page);
      setTotalPages(data.totalPages);
      setTotal(data.total);
    } catch (err) {
      if (requestId !== requestRef.current || selectedPuuidRef.current !== puuid) return;
      setMatches([]);
      setPage(nextPage);
      setTotalPages(1);
      setTotal(0);
      setMatchesError(toErrorMessage(err, 'Não foi possível carregar o histórico'));
    } finally {
      if (requestId === requestRef.current) {
        setIsLoadingMatches(false);
      }
    }
  }, []);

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
      setPage(1);
      setTotalPages(1);
      setTotal(0);
      setRefreshError(null);

      if (options?.updateUrl !== false) {
        void router.push(
          { pathname: '/', query: { puuid: player.puuid } },
          undefined,
          { shallow: true, scroll: false }
        );
      }

      await loadPage(player.puuid, 1);
    },
    [loadPage, router]
  );

  const goToPage = useCallback(
    (nextPage: number) => {
      const puuid = selectedPuuidRef.current;
      if (!puuid || isLoadingMatches) return;
      if (nextPage < 1 || nextPage > totalPages) return;
      void loadPage(puuid, nextPage);
    },
    [isLoadingMatches, loadPage, totalPages]
  );

  const refreshMatches = useCallback(async () => {
    const puuid = selectedPuuidRef.current;
    if (!puuid || isRefreshing) return;

    const requestId = ++requestRef.current;
    setIsRefreshing(true);
    setRefreshError(null);
    setMatchesError(null);

    try {
      const data = await refreshPlayerMatches(puuid);
      if (requestId !== requestRef.current || selectedPuuidRef.current !== puuid) return;

      setMatches(data.matches || []);
      setPage(data.page);
      setTotalPages(data.totalPages);
      setTotal(data.total);
      setExpandedMatchId(null);
    } catch (err) {
      setRefreshError(toErrorMessage(err, 'Não foi possível atualizar o histórico'));
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing]);

  const goHome = useCallback(
    (options?: SelectOptions) => {
      const hadOpenPlayer = selectedPuuidRef.current !== null;

      requestRef.current += 1;
      selectedPuuidRef.current = null;
      setCurrentView('home');
      setSelectedPlayer(null);
      setMatches([]);
      setPage(1);
      setTotalPages(1);
      setTotal(0);
      setExpandedMatchId(null);
      setRefreshError(null);
      setMatchesError(null);
      setIsLoadingMatches(false);
      setIsRefreshing(false);

      if (options?.updateUrl !== false && (hadOpenPlayer || router.query.puuid)) {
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
    page,
    totalPages,
    total,
    isLoadingMatches,
    isRefreshing,
    refreshError,
    matchesError,
    expandedMatchId,
    selectPlayer,
    goToPage,
    refreshMatches,
    goHome,
    toggleExpand,
  };
}
