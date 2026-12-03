import type { NextApiResponse } from 'next';
import { assertRankingEnv, getRiotApiKey } from '@/server/env';
import { syncPlayerMatches } from '@/server/ranking/syncMatches';
import { recomputeWeeklyForPlayers } from '@/server/ranking/weeklyStats';
import { getSupabaseAdmin } from '@/server/supabase/admin';
import { finishCronRun, startCronRun } from '@/server/supabase/cronRuns';
import { getSyncValue, markSync, setSyncValue } from '@/server/supabase/syncState';

const CURSOR_KEY = 'matches:bulk:cursor';
const MAX_REPORTED_ERRORS = 10;

function budgetMs(): number {
  const value = Number(process.env.MATCH_SYNC_BUDGET_MS);
  return Number.isFinite(value) && value > 0 ? value : 240_000;
}

interface PlayerSyncRow {
  puuid: string;
  riot_id: string | null;
  game_name: string;
  tag_line: string;
  region: string | null;
}

export interface MatchesSyncSummary {
  total: number;
  synced: number;
  failed: number;
  skipped: number;
  fetched: number;
  discovered: number;
  durationMs: number;
  nextCursor: string | null;
  weekly: { currentWeek: string; previousWeek: string; rows: number } | null;
  weeklyWarning: string | null;
  errors: string[];
}

/**
 * Job noturno de histórico.
 *
 * Percorre os jogadores em ordem, começando pelo cursor salvo, e para quando o
 * orçamento de tempo acaba. O próximo run continua do jogador pendente — isso
 * evita que os últimos da lista nunca sejam sincronizados.
 *
 * Depois do sync, recalcula a semana atual e a anterior (domingo a domingo) a
 * partir de `player_matches`. Quem falhou ou ficou pendente é marcado como
 * parcial.
 */
export async function runMatchesSync(res: NextApiResponse): Promise<void> {
  const run = await startCronRun('sync-matches');

  try {
    assertRankingEnv();
    const apiKey = getRiotApiKey();
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('players')
      .select('puuid, riot_id, game_name, tag_line, region')
      .order('game_name', { ascending: true });

    if (error) throw new Error(error.message);

    const players = (data ?? []) as PlayerSyncRow[];
    const startedAt = Date.now();

    if (players.length === 0) {
      await finishCronRun(run, 'success', 'Nenhum jogador cadastrado.');
      return res.status(200).json({
        success: true,
        message: 'Nenhum jogador cadastrado.',
        total: 0,
        synced: 0,
        failed: 0,
        skipped: 0,
        fetched: 0,
        discovered: 0,
        durationMs: Date.now() - startedAt,
        nextCursor: null,
        weekly: null,
        weeklyWarning: null,
        errors: [],
      });
    }

    const cursor = await getSyncValue(CURSOR_KEY);
    const foundIndex = cursor ? players.findIndex((player) => player.puuid === cursor) : -1;
    const startIndex = foundIndex >= 0 ? foundIndex : 0;

    const errors: string[] = [];
    // Começa considerando todos pendentes; remove quem sincronizar por completo.
    const partialPuuids = new Set(players.map((player) => player.puuid));

    let synced = 0;
    let failed = 0;
    let fetched = 0;
    let discovered = 0;
    let nextCursor: string | null = null;
    let processed = 0;

    for (let offset = 0; offset < players.length; offset += 1) {
      const index = (startIndex + offset) % players.length;
      const player = players[index];

      // Sempre processa pelo menos um jogador, mesmo se o orçamento já estourou.
      if (offset > 0 && Date.now() - startedAt > budgetMs()) {
        nextCursor = player.puuid;
        break;
      }

      try {
        const result = await syncPlayerMatches({
          apiKey,
          puuid: player.puuid,
          region: player.region || 'americas',
          deadline: startedAt + budgetMs(),
        });

        synced += 1;
        processed += 1;
        fetched += result.fetchedCount;
        discovered += result.discoveredCount;

        // Backlog restante (teto, deadline ou detalhe que falhou): a semana
        // pode estar incompleta até o próximo run.
        if (result.truncated || result.discoveredCount > result.fetchedCount) {
          partialPuuids.add(player.puuid);
        } else {
          partialPuuids.delete(player.puuid);
        }
      } catch (err) {
        failed += 1;
        const message = err instanceof Error ? err.message : String(err);
        if (errors.length < MAX_REPORTED_ERRORS) {
          errors.push(`${player.game_name}#${player.tag_line}: ${message}`);
        }
        console.error(
          `[matchesSync] falha ao sincronizar ${player.game_name}#${player.tag_line}:`,
          message
        );
      }
    }

    const skipped = players.length - processed - failed;

    let weekly: MatchesSyncSummary['weekly'] = null;
    let weeklyWarning: string | null = null;

    try {
      weekly = await recomputeWeeklyForPlayers(
        players.map((player) => ({
          puuid: player.puuid,
          riotId: player.riot_id || `${player.game_name}#${player.tag_line}`,
        })),
        { partialPuuids }
      );
    } catch (err) {
      weeklyWarning = err instanceof Error ? err.message : String(err);
      console.error('[matchesSync] erro ao recalcular weekly_stats:', err);
    }

    if (nextCursor) {
      await setSyncValue(CURSOR_KEY, nextCursor);
    } else {
      await setSyncValue(CURSOR_KEY, null);
    }

    if (synced > 0) {
      await markSync('matches:bulk');
    }

    const allFailed = failed > 0 && synced === 0;
    const status = allFailed ? 'error' : failed > 0 || skipped > 0 ? 'partial' : 'success';

    const message = allFailed
      ? 'Nenhum histórico foi atualizado.'
      : `Histórico: ${synced} sincronizado(s), ${failed} falha(s), ${skipped} pendente(s).`;

    const summary: MatchesSyncSummary = {
      total: players.length,
      synced,
      failed,
      skipped,
      fetched,
      discovered,
      durationMs: Date.now() - startedAt,
      nextCursor,
      weekly,
      weeklyWarning,
      errors,
    };

    await finishCronRun(run, status, message, summary);

    return res.status(allFailed ? 502 : 200).json({
      success: !allFailed,
      message,
      ...summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao sincronizar históricos';
    console.error('Erro no cron de históricos:', err);
    await finishCronRun(run, 'error', message);
    return res.status(500).json({ error: message });
  }
}
