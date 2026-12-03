import { useEffect, useState } from 'react';
import { getLiveGameMinutes, isPlayerLive } from '@/lib/liveStatus';
import type { ProcessedPlayer } from '@/types/player';

interface LiveGamesBannerProps {
  players: ProcessedPlayer[];
  onSelectPlayer: (player: ProcessedPlayer) => void;
}

/**
 * Banner da home com quem está em partida agora. O relógio interno faz a
 * duração e a validade do dado avançarem sem precisar recarregar a página.
 */
export function LiveGamesBanner({ players, onSelectPlayer }: LiveGamesBannerProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const live = players.filter((player) => isPlayerLive(player, now));
  if (live.length === 0) return null;

  return (
    <div
      style={{
        marginBottom: 16,
        padding: '12px 16px',
        borderRadius: 10,
        border: '1px solid #2a4a3a',
        background: 'linear-gradient(90deg, #14251d 0%, #1f2026 100%)',
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          fontSize: '0.78rem',
          fontWeight: 'bold',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color: '#2ecc71',
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            backgroundColor: '#2ecc71',
            boxShadow: '0 0 8px #2ecc71',
          }}
        />
        Em partida agora
      </span>

      {live.map((player) => {
        const minutes = getLiveGameMinutes(player, now);
        return (
          <button
            key={player.puuid}
            type="button"
            onClick={() => onSelectPlayer(player)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 10px',
              borderRadius: 999,
              border: '1px solid #2c4a3a',
              backgroundColor: '#18191e',
              color: '#d1d4dc',
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <strong style={{ color: '#5383e8' }}>{player.riotId}</strong>
            {minutes !== null && (
              <span style={{ color: '#808088' }}>há {minutes} min</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
