import type { NextApiResponse } from 'next';
import { assertRankingEnv, getRiotApiKey } from '@/server/env';
import { syncLiveGames } from '@/server/ranking/syncLiveGames';

/**
 * Lógica compartilhada do cron de partidas ao vivo (1x por minuto).
 */
export async function runLiveGamesSync(res: NextApiResponse): Promise<void> {
  try {
    assertRankingEnv();
    const summary = await syncLiveGames(getRiotApiKey());

    const allFailed = summary.failed > 0 && summary.inGame + summary.offline === 0;
    const status = allFailed ? 502 : 200;

    res.status(status).json({
      success: !allFailed,
      message: allFailed
        ? 'Nenhum jogador foi checado no Spectator-V5.'
        : `Checagem ao vivo: ${summary.inGame} em partida, ${summary.offline} fora, ${summary.failed} falha(s).`,
      ...summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro ao checar partidas ao vivo';
    console.error('Erro no cron de partidas ao vivo:', err);
    res.status(500).json({ error: message });
  }
}
