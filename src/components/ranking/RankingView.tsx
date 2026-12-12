import { Button } from '@/components/atoms/Button';
import { GrinderCard } from '@/components/ranking/GrinderCard';
import { LiveGamesBanner } from '@/components/ranking/LiveGamesBanner';
import { RankingTable } from '@/components/ranking/RankingTable';
import { WeeklyCard } from '@/components/ranking/WeeklyCard';
import type { ProcessedPlayer } from '@/types/player';

interface RankingViewProps {
  players: ProcessedPlayer[];
  isLoading: boolean;
  lastUpdated: Date | null;
  error?: string | null;
  topGrinder: ProcessedPlayer | null;
  grinderTotalGames: number;
  grinderEstimatedHours: number;
  onSelectPlayer: (player: ProcessedPlayer) => void;
  onUpdate: () => void;
}

export function RankingView({
  players,
  isLoading,
  lastUpdated,
  error,
  topGrinder,
  grinderTotalGames,
  grinderEstimatedHours,
  onSelectPlayer,
  onUpdate,
}: RankingViewProps) {
  return (
    <main style={{ maxWidth: 1150, margin: '32px auto', padding: '0 16px' }}>
      {error && (
        <div
          role="alert"
          style={{
            marginBottom: 16,
            padding: '12px 16px',
            borderRadius: 8,
            border: '1px solid #7a3a4a',
            backgroundColor: '#3a2230',
            color: '#ffd2d6',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <span>{error}</span>
          <Button variant="ghost" onClick={onUpdate}>
            Tentar novamente
          </Button>
        </div>
      )}

      <LiveGamesBanner players={players} onSelectPlayer={onSelectPlayer} />

      <div
        className="ranking-layout"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 300px) minmax(0, 1fr)',
          gap: 24,
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <GrinderCard
            player={topGrinder}
            isLoading={isLoading}
            totalGames={grinderTotalGames}
            estimatedHours={grinderEstimatedHours}
            onSelect={onSelectPlayer}
          />
          <WeeklyCard players={players} onSelect={onSelectPlayer} />
        </div>
        <RankingTable
          players={players}
          isLoading={isLoading}
          lastUpdated={lastUpdated}
          onSelectPlayer={onSelectPlayer}
          onUpdate={onUpdate}
        />
      </div>
    </main>
  );
}
