import { RankingEmptyState } from '@/components/ranking/RankingEmptyState';
import { RankingLoading } from '@/components/ranking/RankingLoading';
import { RankingRow } from '@/components/ranking/RankingRow';
import type { ProcessedPlayer } from '@/types/player';

interface RankingTableProps {
  players: ProcessedPlayer[];
  isLoading: boolean;
  lastUpdated: Date | null;
  onSelectPlayer: (player: ProcessedPlayer) => void;
  onUpdate: () => void;
}

export function RankingTable({
  players,
  isLoading,
  lastUpdated,
  onSelectPlayer,
  onUpdate,
}: RankingTableProps) {
  return (
    <div
      style={{
        backgroundColor: '#183a5a',
        borderRadius: 12,
        border: '1px solid #2e5a82',
        boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          padding: '20px 24px',
          borderBottom: '1px solid #2e5a82',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <h2 className="christmas-font" style={{ margin: 0, fontSize: '1.55rem', fontWeight: 700, color: '#fff6ea' }}>
          Ranking da Galera
        </h2>
        <span style={{ fontSize: '0.8rem', color: '#a8c0d8' }}>
          {lastUpdated
            ? `Atualizado em ${lastUpdated.toLocaleString('pt-BR')}`
            : 'Ainda não sincronizado'}
        </span>
      </div>

      <div style={{ overflowX: 'auto', minHeight: 250, position: 'relative' }}>
        {isLoading ? (
          <RankingLoading />
        ) : players.length === 0 ? (
          <RankingEmptyState onUpdate={onUpdate} />
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
            <thead>
              <tr
                style={{
                  backgroundColor: '#132f4a',
                  color: '#a8c0d8',
                  borderBottom: '1px solid #2e5a82',
                  fontSize: '0.8rem',
                  textTransform: 'uppercase',
                }}
              >
                <th style={{ padding: '14px 16px', textAlign: 'center', width: 60 }}>#</th>
                <th style={{ padding: '14px 16px' }}>Invocador</th>
                <th style={{ padding: '14px 16px' }}>Elo</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>PDL</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>Vitórias / Derrotas</th>
                <th style={{ padding: '14px 16px', textAlign: 'right' }}>Win Rate</th>
              </tr>
            </thead>
            <tbody>
              {players.map((player, index) => (
                <RankingRow
                  key={player.puuid || player.riotId}
                  player={player}
                  index={index}
                  onSelect={onSelectPlayer}
                />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
