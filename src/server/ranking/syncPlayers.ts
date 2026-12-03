import trackedPlayers from '../../../shared/tracked-players.json';
import { DELAY_BETWEEN_REQUESTS_MS, sleep } from '@/server/http/sleep';
import { toPlayerUpsert } from '@/server/mappers/playerMapper';
import { fetchAccountByRiotId } from '@/server/riot/account';
import { fetchLeagueEntries, findSoloQueueEntry } from '@/server/riot/league';
import { fetchSummonerByPuuid } from '@/server/riot/summoner';
import { snapshotPlayerRank } from '@/server/ranking/rankHistory';
import { getSupabaseAdmin } from '@/server/supabase/admin';
import { markSync } from '@/server/supabase/syncState';
import type { TrackedPlayer } from '@/types/player';

export interface SyncResult {
  total: number;
  synced: number;
  failed: number;
  skipped: number;
  durationMs: number;
  errors: string[];
}

const MAX_REPORTED_ERRORS = 20;

function isMissingColumnError(
  error: { code?: string; message?: string },
  columns: string[]
): boolean {
  if (error.code === 'PGRST204' || error.code === '42703') return true;
  const message = error.message || '';
  return columns.some((column) => message.includes(column));
}

function syncTimeBudgetMs(): number {
  const parsed = Number(process.env.SYNC_TIME_BUDGET_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 45_000;
}

/**
 * Sincroniza todos os jogadores monitorados.
 *
 * - Falhas são isoladas por jogador: um erro não interrompe os demais.
 * - Se a League-V4 falhar, o jogador é pulado para não sobrescrever o elo
 *   anterior com "UNRANKED" por engano.
 * - Respeita um orçamento de tempo para não estourar o timeout da função.
 */
export async function syncTrackedPlayers(apiKey: string): Promise<SyncResult> {
  const supabase = getSupabaseAdmin();
  const players = trackedPlayers as TrackedPlayer[];
  const startedAt = Date.now();
  const budgetMs = syncTimeBudgetMs();

  const result: SyncResult = {
    total: players.length,
    synced: 0,
    failed: 0,
    skipped: 0,
    durationMs: 0,
    errors: [],
  };

  const registerError = (player: TrackedPlayer, message: string) => {
    result.failed += 1;
    if (result.errors.length < MAX_REPORTED_ERRORS) {
      result.errors.push(`${player.gameName}#${player.tagLine}: ${message}`);
    }
  };

  for (const player of players) {
    if (Date.now() - startedAt > budgetMs) {
      result.skipped = players.length - result.synced - result.failed;
      console.warn(
        `[ranking] orçamento de ${budgetMs}ms esgotado; ${result.skipped} jogador(es) ficaram para a próxima execução.`
      );
      break;
    }

    try {
      const account = await fetchAccountByRiotId(
        apiKey,
        player.gameName,
        player.tagLine,
        player.region
      );

      if (!account) {
        throw new Error('conta não encontrada (Account-V1)');
      }

      await sleep(DELAY_BETWEEN_REQUESTS_MS);

      const [summoner, league] = await Promise.all([
        fetchSummonerByPuuid(apiKey, account.puuid, player.platform),
        fetchLeagueEntries(apiKey, account.puuid, player.platform),
      ]);

      if (!league.ok) {
        throw new Error(`League-V4 falhou (HTTP ${league.status})`);
      }

      const soloEntry = findSoloQueueEntry(league.entries);

      const payload = toPlayerUpsert({
        puuid: account.puuid,
        gameName: player.gameName,
        tagLine: player.tagLine,
        region: player.region,
        platform: player.platform,
        summonerId: summoner.summonerId,
        profileIconId: summoner.profileIconId,
        soloEntry,
      });

      let { error } = await supabase
        .from('players')
        .upsert(payload, { onConflict: 'puuid' });

      // Compatibilidade com o banco antes da migration que adiciona
      // `region`/`platform`: refaz o upsert sem essas colunas.
      if (error && isMissingColumnError(error, ['region', 'platform'])) {
        const { region, platform, ...legacyPayload } = payload;
        ({ error } = await supabase
          .from('players')
          .upsert(legacyPayload, { onConflict: 'puuid' }));
      }

      if (error) {
        throw new Error(`Supabase: ${error.message}`);
      }

      // Base para a variação de PDL da v2. Nunca derruba o sync do ranking.
      await snapshotPlayerRank({
        puuid: payload.puuid,
        tier: payload.tier,
        rank: payload.rank,
        leaguePoints: payload.league_points,
        wins: payload.wins,
        losses: payload.losses,
      });

      result.synced += 1;
      console.log(`[ranking] ${player.gameName}#${player.tagLine} sincronizado`);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      registerError(player, message);
      console.error(`[ranking] falha ao sincronizar ${player.gameName}#${player.tagLine}:`, message);
    }

    await sleep(DELAY_BETWEEN_REQUESTS_MS);
  }

  result.durationMs = Date.now() - startedAt;

  if (result.synced > 0) {
    await markSync('ranking');
  }

  return result;
}
