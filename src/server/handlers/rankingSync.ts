import type { NextApiResponse } from 'next';
import { assertRankingEnv, getRiotApiKey } from '@/server/env';
import { syncTrackedPlayers } from '@/server/ranking/syncPlayers';

/**
 * Lógica compartilhada pelas rotas de atualização manual e de cron.
 */
export async function runRankingSync(res: NextApiResponse): Promise<void> {
  try {
    assertRankingEnv();
    const summary = await syncTrackedPlayers(getRiotApiKey());

    const allFailed = summary.synced === 0 && summary.failed > 0;
    const status = allFailed ? 502 : 200;

    res.status(status).json({
      success: !allFailed,
      message: allFailed
        ? 'Nenhum jogador foi atualizado. Verifique os logs do servidor.'
        : `Ranking atualizado: ${summary.synced} sucesso(s), ${summary.failed} falha(s), ${summary.skipped} ignorado(s).`,
      ...summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar ranking';
    console.error('Erro ao atualizar ranking:', err);
    res.status(500).json({ error: message });
  }
}
