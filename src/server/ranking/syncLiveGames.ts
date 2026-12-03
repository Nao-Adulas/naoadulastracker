import { DELAY_BETWEEN_REQUESTS_MS, sleep } from '@/server/http/sleep';
import { fetchActiveGame } from '@/server/riot/spectator';
import { getSupabaseAdmin } from '@/server/supabase/admin';
import { markSync } from '@/server/supabase/syncState';

const MAX_REPORTED_ERRORS = 10;
let missingColumnWarned = false;

export interface LiveGamesResult {
  total: number;
  inGame: number;
  offline: number;
  failed: number;
  durationMs: number;
  errors: string[];
}

function isMissingLiveColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  return /live_checked_at/i.test(error.message || '');
}

function warnMissingColumn(): void {
  if (missingColumnWarned) return;
  console.warn(
    '[liveGames] coluna "players.live_checked_at" ausente. Rode a migration 20261203000000_cron_jobs para o banner expirar corretamente.'
  );
  missingColumnWarned = true;
}

interface PlayerLiveRow {
  puuid: string;
  platform: string | null;
}

/**
 * Consulta o Spectator-V5 de cada jogador e atualiza o estado "em partida".
 *
 * - HTTP 200: está em partida (grava gameId e início).
 * - HTTP 404: não está em partida (limpa o estado).
 * - Qualquer outro status: não mexe no estado; a UI expira pelo
 *   `live_checked_at` antigo.
 */
export async function syncLiveGames(apiKey: string): Promise<LiveGamesResult> {
  const startedAt = Date.now();
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase.from('players').select('puuid, platform');
  if (error) throw new Error(error.message);

  const players = (data ?? []) as PlayerLiveRow[];
  const errors: string[] = [];
  let inGame = 0;
  let offline = 0;
  let failed = 0;

  for (const player of players) {
    const result = await fetchActiveGame(
      apiKey,
      player.puuid,
      player.platform || 'br1'
    );

    const checkedAt = new Date().toISOString();
    let update: Record<string, unknown> | null = null;

    if (result.status === 200 && result.data) {
      inGame += 1;
      update = {
        is_online: true,
        current_game_id: String(result.data.gameId),
        game_start_time: result.data.gameStartTime,
        live_checked_at: checkedAt,
      };
    } else if (result.status === 404) {
      offline += 1;
      update = {
        is_online: false,
        current_game_id: null,
        game_start_time: null,
        live_checked_at: checkedAt,
      };
    } else {
      failed += 1;
      if (errors.length < MAX_REPORTED_ERRORS) {
        errors.push(`${player.puuid}: Spectator-V5 HTTP ${result.status || 'sem resposta'}`);
      }
    }

    if (update) {
      const { error: updateError } = await supabase
        .from('players')
        .update(update)
        .eq('puuid', player.puuid);

      if (updateError) {
        if (isMissingLiveColumn(updateError)) {
          warnMissingColumn();
          // Ainda grava o estado básico; só o TTL fica indisponível.
          const { live_checked_at, ...legacyUpdate } = update;
          void live_checked_at;
          await supabase
            .from('players')
            .update(legacyUpdate)
            .eq('puuid', player.puuid);
        } else {
          failed += 1;
          if (errors.length < MAX_REPORTED_ERRORS) {
            errors.push(`${player.puuid}: Supabase ${updateError.message}`);
          }
        }
      }
    }

    await sleep(DELAY_BETWEEN_REQUESTS_MS);
  }

  await markSync('live-games');

  return {
    total: players.length,
    inGame,
    offline,
    failed,
    durationMs: Date.now() - startedAt,
    errors,
  };
}
