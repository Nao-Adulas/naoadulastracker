import type { NextApiResponse } from 'next';
import { assertRankingEnv, getRiotApiKey } from '@/server/env';
import { syncTrackedPlayers } from '@/server/ranking/syncPlayers';
import { finishCronRun, startCronRun } from '@/server/supabase/cronRuns';

export interface RankingSyncOptions {
  /** Quando informado, registra a execução em `cron_runs`. */
  job?: string;
}

/**
 * Lógica compartilhada pelas rotas de atualização manual e de cron.
 */
export async function runRankingSync(
  res: NextApiResponse,
  options: RankingSyncOptions = {}
): Promise<void> {
  const run = options.job ? await startCronRun(options.job) : null;

  try {
    assertRankingEnv();
    const summary = await syncTrackedPlayers(getRiotApiKey());

    const allFailed = summary.synced === 0 && summary.failed > 0;
    const status = allFailed ? 502 : 200;
    const message = allFailed
      ? 'Nenhum jogador foi atualizado. Verifique os logs do servidor.'
      : `Ranking atualizado: ${summary.synced} sucesso(s), ${summary.failed} falha(s), ${summary.skipped} ignorado(s).`;

    if (run) {
      const cronStatus =
        allFailed ? 'error' : summary.failed > 0 || summary.skipped > 0 ? 'partial' : 'success';
      await finishCronRun(run, cronStatus, message, summary);
    }

    res.status(status).json({
      success: !allFailed,
      message,
      ...summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar ranking';
    console.error('Erro ao atualizar ranking:', err);
    if (run) await finishCronRun(run, 'error', message);
    res.status(500).json({ error: message });
  }
}
