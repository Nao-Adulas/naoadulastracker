import { ProfileIcon } from '@/components/atoms/ProfileIcon';
import { Button } from '@/components/atoms/Button';
import { TierIcon } from '@/components/atoms/TierIcon';
import type { ProcessedPlayer } from '@/types/player';

interface PlayerHeroProps {
  player: ProcessedPlayer;
  isRefreshing: boolean;
  refreshError: string | null;
  onRefresh: () => void;
}

export function PlayerHero({ player, isRefreshing, refreshError, onRefresh }: PlayerHeroProps) {
  return (
    <div
      style={{
        backgroundColor: '#183a5a',
        borderRadius: 12,
        border: '1px solid #2e5a82',
        padding: 24,
        display: 'flex',
        alignItems: 'center',
        gap: 20,
        marginBottom: 24,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ position: 'relative' }}>
        <ProfileIcon iconId={player.profileIconId} size={64} border="2px solid #ffd166" />
        <TierIcon
          tier={player.tier}
          size={42}
          style={{ position: 'absolute', bottom: -8, right: -12 }}
        />
      </div>

      <div>
        <h1 className="christmas-font" style={{ margin: '0 0 4px 0', fontSize: '2rem', color: '#fff6dc', fontWeight: 700 }}>{player.riotId}</h1>
        <p style={{ margin: 0, color: '#a8c0d8', fontSize: '0.95rem', textTransform: 'capitalize' }}>
          {player.tier !== 'UNRANKED'
            ? `${player.tier} ${player.rank} — ${player.leaguePoints} LP`
            : 'Unranked'}
        </p>
      </div>
      <div style={{ marginLeft: 'auto', textAlign: 'right', flexShrink: 0 }}>
        <Button
          variant="ghost"
          onClick={onRefresh}
          disabled={isRefreshing}
          style={{ whiteSpace: 'nowrap', minWidth: 190, justifyContent: 'center' }}
        >
          {isRefreshing ? 'Atualizando...' : 'Atualizar histórico'}
        </Button>
        {refreshError && (
          <div style={{ marginTop: 6, color: '#ff7f7f', fontSize: '0.8rem' }}>{refreshError}</div>
        )}
      </div>
    </div>
  );
}