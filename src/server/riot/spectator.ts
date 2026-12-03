import { platformUrl, riotGet } from '@/server/riot/client';

export interface ActiveGame {
  gameId: number;
  gameStartTime: number;
  gameLength?: number;
  gameMode?: string;
  gameType?: string;
  participants?: Array<{ puuid: string; championId?: number; teamId?: number }>;
}

/**
 * Spectator-V5: devolve 200 com a partida ativa ou 404 quando o jogador não
 * está em jogo. 404 é resposta esperada, não erro.
 *
 * Usa timeout curto (2,5s) e nenhum retry porque esse endpoint é chamado a
 * cada minuto para todos os jogadores: 9 × (2,5s + 250ms) ainda cabe no limite
 * de 30s do agendador externo, mesmo no pior caso.
 */
export function fetchActiveGame(apiKey: string, puuid: string, platform: string) {
  const url = platformUrl(
    platform,
    `/lol/spectator/v5/active-games/by-summoner/${encodeURIComponent(puuid)}`
  );
  return riotGet<ActiveGame>(url, apiKey, { retries: 0, timeoutMs: 2_500 });
}
