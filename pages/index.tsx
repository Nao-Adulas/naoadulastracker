import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect } from 'react';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppShell } from '@/components/layout/AppShell';
import { PlayerDetailView } from '@/components/matches/PlayerDetailView';
import { RankingView } from '@/components/ranking/RankingView';
import { usePlayerMatches } from '@/hooks/usePlayerMatches';
import { useRanking } from '@/hooks/useRanking';

export default function Home() {
  const router = useRouter();
  const ranking = useRanking();
  const detail = usePlayerMatches();

  const deepLinkPuuid = typeof router.query.puuid === 'string' ? router.query.puuid : null;
  const { selectedPlayer, selectPlayer, goHome, currentView } = detail;
  const isHome = currentView === 'home' || !selectedPlayer;

  // Abre o detalhe quando a URL tem ?puuid=... (deep link / refresh / forward).
  useEffect(() => {
    if (!deepLinkPuuid) return;
    if (selectedPlayer?.puuid === deepLinkPuuid) return;

    const player = ranking.players.find((item) => item.puuid === deepLinkPuuid);
    if (player) void selectPlayer(player, { updateUrl: false });
  }, [deepLinkPuuid, ranking.players, selectedPlayer?.puuid, selectPlayer]);

  // Botão "voltar" do navegador: volta para o ranking sem criar nova entrada.
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      if (!params.get('puuid')) goHome({ updateUrl: false });
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [goHome]);

  const linkError =
    deepLinkPuuid &&
    !ranking.isLoading &&
    ranking.players.length > 0 &&
    !ranking.players.some((player) => player.puuid === deepLinkPuuid)
      ? 'O jogador do link não foi encontrado no ranking.'
      : null;

  return (
    <AppShell>
      <Head>
        <title>NaoAdulas.gg — Ranking de League of Legends</title>
        <meta
          name="description"
          content="Ranking privado de League of Legends com elo, PDL, win rate e histórico de partidas."
        />
      </Head>
      <AppHeader
        showUpdate={isHome}
        isLoading={ranking.isLoading}
        onLogoClick={() => detail.goHome()}
        onUpdate={ranking.updateRanking}
      />
      {isHome || !selectedPlayer ? (
        <RankingView
          players={ranking.players}
          isLoading={ranking.isLoading}
          lastUpdated={ranking.lastUpdated}
          error={ranking.error || linkError}
          topGrinder={ranking.topGrinder}
          grinderTotalGames={ranking.grinderTotalGames}
          grinderEstimatedHours={ranking.grinderEstimatedHours}
          onSelectPlayer={detail.selectPlayer}
          onUpdate={ranking.updateRanking}
        />
      ) : (
        <PlayerDetailView
          player={selectedPlayer}
          matches={detail.matches}
          isLoading={detail.isLoadingMatches}
          isRefreshing={detail.isRefreshing}
          refreshError={detail.refreshError}
          matchesError={detail.matchesError}
          expandedMatchId={detail.expandedMatchId}
          onBack={() => detail.goHome()}
          onRefresh={detail.refreshMatches}
          onToggleExpand={detail.toggleExpand}
        />
      )}
    </AppShell>
  );
}
