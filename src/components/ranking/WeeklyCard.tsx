import { ProfileIcon } from '@/components/atoms/ProfileIcon';
import { useWeeklyStats } from '@/hooks/useWeeklyStats';
import type { ProcessedPlayer } from '@/types/player';

interface WeeklyCardProps {
  players: ProcessedPlayer[];
  onSelect: (player: ProcessedPlayer) => void;
}

/**
 * "Mais jogou na semana". Usa a semana passada quando ela já tem dados
 * fechados; caso contrário, mostra a semana em andamento.
 */
export function WeeklyCard({ players, onSelect }: WeeklyCardProps) {
  const { data, isLoading } = useWeeklyStats();

  const period = data
    ? data.current.stats.length > 0
      ? data.current
      : data.previous
    : null;
  const top = period?.topGames.player ?? null;
  const player = top ? players.find((item) => item.puuid === top.puuid) ?? null : null;

  return (
    <aside
      style={{
        backgroundColor: '#1f2026',
        borderRadius: 12,
        border: '1px solid #2c2d33',
        padding: 20,
        boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <span style={{ fontSize: '1.2rem' }}>📅</span>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 'bold', color: '#2ecc71' }}>
          Mais Jogou na Semana
        </h3>
      </div>
      <div style={{ fontSize: '0.72rem', color: '#808088', marginBottom: 14 }}>
        {period
          ? period.isCurrent
            ? `Semana em andamento (${period.weekStart})`
            : `Semana passada (${period.weekStart})`
          : 'Domingo a domingo'}
      </div>

      {top && period ? (
        <div
          onClick={() => player && onSelect(player)}
          style={{
            backgroundColor: '#18191e',
            border: '1px solid #2c2d33',
            borderRadius: 8,
            padding: 16,
            textAlign: 'center',
            cursor: player ? 'pointer' : 'default',
            transition: 'transform 0.2s, border-color 0.2s',
          }}
          onMouseEnter={(e) => {
            if (!player) return;
            e.currentTarget.style.borderColor = '#2ecc71';
            e.currentTarget.style.transform = 'translateY(-2px)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = '#2c2d33';
            e.currentTarget.style.transform = 'translateY(0)';
          }}
        >
          {player ? (
            <div style={{ position: 'relative', display: 'inline-block', marginBottom: 12 }}>
              <ProfileIcon
                iconId={player.profileIconId}
                size={64}
                border="2px solid #2ecc71"
              />
            </div>
          ) : (
            <div style={{ fontSize: '2rem', marginBottom: 8 }}>🏆</div>
          )}

          <h4
            style={{
              margin: '0 0 4px 0',
              fontSize: '1.05rem',
              color: '#5383e8',
              fontWeight: 'bold',
            }}
          >
            {top.riotId}
          </h4>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-around',
              backgroundColor: '#1f2026',
              borderRadius: 6,
              padding: '10px 8px',
              border: '1px solid #2c2d33',
              marginTop: 12,
            }}
          >
            <div>
              <div style={{ fontSize: '0.70rem', color: '#808088', textTransform: 'uppercase' }}>
                Partidas
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#fff' }}>
                {top.games} jogos
              </div>
            </div>
            <div style={{ borderLeft: '1px solid #2c2d33' }} />
            <div>
              <div style={{ fontSize: '0.70rem', color: '#808088', textTransform: 'uppercase' }}>
                Vitórias
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#2ecc71' }}>
                {top.wins}V
              </div>
            </div>
            <div style={{ borderLeft: '1px solid #2c2d33' }} />
            <div>
              <div style={{ fontSize: '0.70rem', color: '#808088', textTransform: 'uppercase' }}>
                Derrotas
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 'bold', color: '#e74c3c' }}>
                {top.losses}D
              </div>
            </div>
          </div>

          {top.isPartial && (
            <div style={{ marginTop: 10, fontSize: '0.72rem', color: '#f5b7bd' }}>
              Dados parciais: algum sync falhou nesta semana.
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            color: '#808088',
            fontSize: '0.85rem',
            textAlign: 'center',
            padding: '20px 0',
          }}
        >
          {isLoading ? 'Calculando...' : 'Sem partidas registradas na semana'}
        </div>
      )}
    </aside>
  );
}
