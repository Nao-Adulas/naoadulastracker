import { Button } from '@/components/atoms/Button';
import { MatchHistory } from '@/components/matches/MatchHistory';
import { PlayerHero } from '@/components/matches/PlayerHero';
import type { MatchSummary } from '@/types/match';
import type { ProcessedPlayer } from '@/types/player';

interface PlayerDetailViewProps {
  player: ProcessedPlayer;
  matches: MatchSummary[];
  isLoading: boolean;
  isRefreshing: boolean;
  refreshError: string | null;
  matchesError: string | null;
  page: number;
  totalPages: number;
  total: number;
  expandedMatchId: string | null;
  onBack: () => void;
  onRefresh: () => void;
  onToggleExpand: (matchId: string) => void;
  onGoToPage: (page: number) => void;
}

export function PlayerDetailView({
  player,
  matches,
  isLoading,
  isRefreshing,
  refreshError,
  matchesError,
  page,
  totalPages,
  total,
  expandedMatchId,
  onBack,
  onRefresh,
  onToggleExpand,
  onGoToPage,
}: PlayerDetailViewProps) {
  return (
    <main style={{ maxWidth: 950, margin: '32px auto', padding: '0 16px' }}>
      <Button variant="ghost" onClick={onBack} style={{ marginBottom: 16 }}>
        ← Voltar ao Ranking
      </Button>
      <PlayerHero
        player={player}
        isRefreshing={isRefreshing}
        refreshError={refreshError}
        onRefresh={onRefresh}
      />
      <h3 style={{ fontSize: '1.1rem', marginBottom: 12, color: '#fff6ea' }}>Histórico de Partidas</h3>
      <MatchHistory
        matches={matches}
        isLoading={isLoading || isRefreshing}
        error={matchesError}
        selectedPuuid={player.puuid}
        page={page}
        totalPages={totalPages}
        total={total}
        expandedMatchId={expandedMatchId}
        onToggleExpand={onToggleExpand}
        onGoToPage={onGoToPage}
      />
    </main>
  );
}
