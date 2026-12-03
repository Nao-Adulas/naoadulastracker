import type { ProcessedPlayer } from '@/types/player';

/** Tempo máximo que um resultado do Spectator-V5 é considerado fresco. */
export const LIVE_STATUS_TTL_MS = 3 * 60 * 1000;

/**
 * Um jogador só aparece como "em partida" se o último check foi definitivo e
 * recente. Isso evita banner preso quando o cron de 1 minuto para de rodar.
 *
 * Antes da migration que cria `live_checked_at`, cai no comportamento antigo
 * (confia apenas em `is_online`).
 */
export function isPlayerLive(player: ProcessedPlayer, now = Date.now()): boolean {
  if (!player.is_online) return false;
  if (!player.liveCheckedAt) return true;

  const checkedAt = Date.parse(player.liveCheckedAt);
  if (!Number.isFinite(checkedAt)) return false;

  return now - checkedAt <= LIVE_STATUS_TTL_MS;
}

/** Minutos desde o início da partida; `null` se a Riot não informou. */
export function getLiveGameMinutes(
  player: ProcessedPlayer,
  now = Date.now()
): number | null {
  if (!player.gameStartTime || !Number.isFinite(player.gameStartTime)) return null;
  return Math.max(0, Math.floor((now - player.gameStartTime) / 60_000));
}
