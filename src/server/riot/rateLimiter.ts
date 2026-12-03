import { sleep } from '@/server/http/sleep';

function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/**
 * Limite de requisições por janela. O padrão (100 a cada 2 minutos) é o limite
 * da chave pessoal/desenvolvimento da Riot. Chaves de produção podem aumentar
 * via `RIOT_REQUESTS_PER_WINDOW`.
 */
const LIMIT = readPositiveInt(process.env.RIOT_REQUESTS_PER_WINDOW, 100);
const WINDOW_MS = readPositiveInt(process.env.RIOT_RATE_WINDOW_MS, 120_000);

const startedAt: number[] = [];
let queue: Promise<void> = Promise.resolve();

function forgetExpired(now: number): void {
  while (startedAt.length > 0 && now - startedAt[0] >= WINDOW_MS) {
    startedAt.shift();
  }
}

/**
 * Reserva uma "vaga" de requisição na janela deslizante.
 *
 * Isso é um limitador por processo: em uma mesma invocação serverless ele
 * impede rajadas que estouram o limite da Riot. Invocações simultâneas (ex.:
 * cron de 1 min + sync noturno) ainda têm limitadores independentes.
 */
export function acquireRiotSlot(): Promise<void> {
  const next = queue.then(async () => {
    for (;;) {
      const now = Date.now();
      forgetExpired(now);

      if (startedAt.length < LIMIT) {
        startedAt.push(now);
        return;
      }

      const wait = WINDOW_MS - (now - startedAt[0]) + 100;
      await sleep(Math.min(Math.max(wait, 250), 5_000));
    }
  });

  // A fila não deve quebrar se uma reserva falhar.
  queue = next.catch(() => undefined);
  return next;
}

/** Usado apenas em testes/diagnóstico. */
export function getRiotRateLimitState(): { used: number; limit: number; windowMs: number } {
  forgetExpired(Date.now());
  return { used: startedAt.length, limit: LIMIT, windowMs: WINDOW_MS };
}
