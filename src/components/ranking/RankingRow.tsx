import { OnlineBadge } from '@/components/atoms/OnlineBadge';
import { ProfileIcon } from '@/components/atoms/ProfileIcon';
import { RankMedal } from '@/components/atoms/RankMedal';
import { TierIcon } from '@/components/atoms/TierIcon';
import { isPlayerLive } from '@/lib/liveStatus';
import { formatWinRate } from '@/lib/formatters';
import type { ProcessedPlayer } from '@/types/player';

interface RankingRowProps {
  player: ProcessedPlayer;
  index: number;
  onSelect: (player: ProcessedPlayer) => void;
}

export function RankingRow({ player, index, onSelect }: RankingRowProps) {
  return (
    <tr
      onClick={() => onSelect(player)}
      tabIndex={0}
      aria-label={`Ver detalhes de ${player.riotId}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(player);
        }
      }}
      style={{
        borderBottom: '1px solid #2e5a82',
        cursor: 'pointer',
        transition: 'background 0.15s',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = '#1e4468';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = 'transparent';
      }}
    >
      <td style={{ padding: 16, textAlign: 'center', fontWeight: 'bold' }}>
        <RankMedal position={index} />
      </td>
      <td style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <ProfileIcon iconId={player.profileIconId} />
          <TierIcon tier={player.tier} />
          <span style={{ fontWeight: 600, color: '#ffd166' }}>{player.riotId}</span>
          {isPlayerLive(player) && <OnlineBadge />}
        </div>
      </td>
      <td style={{ padding: 16 }}>
        {player.status === 'ERROR' ? (
          <span style={{ color: '#ff7f7f' }}>Erro</span>
        ) : player.status === 'UNRANKED' ? (
          <span style={{ color: '#a8c0d8' }}>Unranked</span>
        ) : (
          <span style={{ fontWeight: 600, color: '#fff6ea', textTransform: 'capitalize' }}>
            {player.tier.toLowerCase()} {player.rank}
          </span>
        )}
      </td>
      <td style={{ padding: 16, textAlign: 'right', fontWeight: 600 }}>
        {player.status === 'SUCCESS' ? `${player.leaguePoints} LP` : '—'}
      </td>
      <td style={{ padding: 16, textAlign: 'right', fontSize: '0.85rem' }}>
        {player.status === 'SUCCESS' ? (
          <span>
            <strong style={{ color: '#5ee0a0' }}>{player.wins}V</strong>{' '}
            <strong style={{ color: '#ff7f7f' }}>{player.losses}D</strong>
          </span>
        ) : (
          '—'
        )}
      </td>
      <td
        style={{
          padding: 16,
          textAlign: 'right',
          fontWeight: 600,
          color: player.winRate && player.winRate >= 50 ? '#ffd166' : '#ff7f7f',
        }}
      >
        {formatWinRate(player.winRate)}
      </td>
    </tr>
  );
}
