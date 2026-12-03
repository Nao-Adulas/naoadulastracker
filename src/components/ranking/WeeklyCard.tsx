import { useWeeklyStats } from '@/hooks/useWeeklyStats';
import type { ProcessedPlayer } from '@/types/player';
import type { WeeklyPeriod, WeeklyTop } from '@/types/weekly';

interface WeeklyCardProps {
  players: ProcessedPlayer[];
  onSelect: (player: ProcessedPlayer) => void;
}

type MetricKey = 'topGames' | 'topWins' | 'topLosses';

const METRICS: Array<{
  key: MetricKey;
  emoji: string;
  label: string;
  color: string;
  format: (value: number) => string;
}> = [
  {
    key: 'topGames',
    emoji: '🎮',
    label: 'Mais jogou',
    color: '#fff',
    format: (value) => `${value} jogos`,
  },
  {
    key: 'topWins',
    emoji: '🏆',
    label: 'Mais vitórias',
    color: '#2ecc71',
    format: (value) => `${value} V`,
  },
  {
    key: 'topLosses',
    emoji: '💀',
    label: 'Mais derrotas',
    color: '#e74c3c',
    format: (value) => `${value} D`,
  },
];

/** `weekStart` vem como YYYY-MM-DD calculado em America/Sao_Paulo. */
function formatWeekRange(weekStart: string): string {
  const [year, month, day] = weekStart.split('-').map(Number);
  if (!year || !month || !day) return weekStart;

  const start = new Date(Date.UTC(year, month - 1, day));
  const end = new Date(start.getTime() + 6 * 24 * 60 * 60 * 1000);
  const format = (date: Date) =>
    `${String(date.getUTCDate()).padStart(2, '0')}/${String(
      date.getUTCMonth() + 1
    ).padStart(2, '0')}`;

  return `${format(start)} a ${format(end)}`;
}

/**
 * Destaques da semana fechada. A semana passada é usada de propósito: os
 * números são definitivos, enquanto a semana atual depende do sync das 04:00.
 */
export function WeeklyCard({ players, onSelect }: WeeklyCardProps) {
  const { data, isLoading } = useWeeklyStats();
  const period: WeeklyPeriod | null = data?.previous ?? null;
  const hasStats = Boolean(period && period.stats.length > 0);

  const handleSelect = (top: WeeklyTop) => {
    if (!top.player) return;
    const player = players.find((item) => item.puuid === top.player?.puuid);
    if (player) onSelect(player);
  };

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
          Destaques da Semana Passada
        </h3>
      </div>
      <div style={{ fontSize: '0.72rem', color: '#808088', marginBottom: 14 }}>
        {period ? `Última semana · ${formatWeekRange(period.weekStart)}` : 'Domingo a domingo'}
      </div>

      {!hasStats ? (
        <div
          style={{
            color: '#808088',
            fontSize: '0.85rem',
            textAlign: 'center',
            padding: '20px 0',
          }}
        >
          {isLoading ? 'Calculando...' : 'Sem partidas registradas na semana passada'}
        </div>
      ) : (
        <>
          {METRICS.map((metric) => {
            const top = period?.[metric.key];
            const stat = top?.player ?? null;
            const player = stat ? players.find((item) => item.puuid === stat.puuid) ?? null : null;
            const value = top?.value ?? 0;

            return (
              <div
                key={metric.key}
                onClick={() => stat && player && onSelect(player)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: '#18191e',
                  border: '1px solid #2c2d33',
                  borderRadius: 8,
                  padding: '10px 12px',
                  marginTop: 8,
                  cursor: player ? 'pointer' : 'default',
                  transition: 'border-color 0.2s, transform 0.2s',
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
                <span style={{ fontSize: '1.05rem' }}>{metric.emoji}</span>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      color: '#808088',
                      textTransform: 'uppercase',
                    }}
                  >
                    {metric.label}
                  </span>
                  <span
                    style={{
                      fontSize: '0.9rem',
                      color: '#fff',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {stat ? stat.riotId : '—'}
                  </span>
                </div>
                <strong style={{ color: metric.color, fontSize: '0.95rem', whiteSpace: 'nowrap' }}>
                  {stat ? metric.format(value) : '—'}
                </strong>
              </div>
            );
          })}

          {period?.stats.some((stat) => stat.isPartial) && (
            <div style={{ marginTop: 10, fontSize: '0.72rem', color: '#f5b7bd' }}>
              Dados parciais: algum sync falhou nesta semana.
            </div>
          )}
        </>
      )}
    </aside>
  );
}
