import { ProfileIcon } from '@/components/atoms/ProfileIcon';
import type { ProcessedPlayer } from '@/types/player';

interface GrinderCardProps {
  player: ProcessedPlayer | null;
  isLoading: boolean;
  totalGames: number;
  estimatedHours: number;
  onSelect: (player: ProcessedPlayer) => void;
}

export function GrinderCard({
  player,
  isLoading,
  totalGames,
  estimatedHours,
  onSelect,
}: GrinderCardProps) {
  return (
    <aside
      style={{
        backgroundColor: '#183a5a',
        borderRadius: 12,
        border: '1px solid #2e5a82',
        padding: 20,
        boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <span style={{ fontSize: '1.2rem' }}>⏳</span>
        <h3 className="christmas-font" style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: '#ffd166' }}>
          Mais Partidas na Season
        </h3>
      </div>

      {player && player.status === 'SUCCESS' ? (
        <div
          onClick={() => onSelect(player)}
          style={{
            backgroundColor: '#132f4a',
            border: '1px solid #2e5a82',
            borderRadius: 8,
            padding: 16,
            textAlign: 'center',
            cursor: 'pointer',
            transition: 'transform 0.2s, border-color 0.2s',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = '#ff7a7a';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = '#2e5a82';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          <div style={{ position: 'relative', display: 'inline-block', marginBottom: 12 }}>
            <ProfileIcon iconId={player.profileIconId} size={64} border="2px solid #ff7a7a" />
          </div>
          <h4 style={{ margin: '0 0 4px 0', fontSize: '1.05rem', color: '#ffd166', fontWeight: 'bold' }}>
            {player.riotId}
          </h4>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-around',
              backgroundColor: '#183a5a',
              borderRadius: 6,
              padding: '10px 8px',
              border: '1px solid #2e5a82',
              marginTop: 12,
            }}
          >
            <div>
              <div style={{ fontSize: '0.70rem', color: '#a8c0d8', textTransform: 'uppercase' }}>
                Total de Partidas
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#fff' }}>
                {totalGames} jogos
              </div>
            </div>
            <div style={{ borderLeft: '1px solid #2e5a82' }} />
            <div>
              <div style={{ fontSize: '0.70rem', color: '#a8c0d8', textTransform: 'uppercase' }}>
                Tempo Estimado
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#ff7a7a' }}>
                ~{estimatedHours} hrs
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            textTransform: 'capitalize',
            color: '#a8c0d8',
            fontSize: '0.85rem',
            textAlign: 'center',
            padding: '20px 0',
          }}
        >
          {isLoading ? 'Calculando...' : 'Sem dados suficientes'}
        </div>
      )}
    </aside>
  );
}
