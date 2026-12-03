function readPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

/** Única fila salva no histórico: Ranqueada Solo/Duo. */
export const SOLO_DUO_QUEUE_ID = 420;

/** Quantidade de partidas por página na interface. */
export const MATCH_PAGE_SIZE = readPositiveInt(process.env.MATCH_PAGE_SIZE, 10);

/** Quantidade de IDs buscados por requisição na Riot ao sincronizar (máx. 100). */
export const MATCH_SYNC_PAGE_SIZE = Math.min(
  100,
  readPositiveInt(process.env.MATCH_SYNC_PAGE_SIZE, 100)
);

/**
 * Teto de páginas de IDs por clique. 10 páginas × 100 IDs cobrem toda a janela
 * de 1000 partidas da Riot, então a sincronização sempre encontra o histórico
 * já salvo (ou o fim da lista) e não deixa buracos.
 */
export const MATCH_SYNC_MAX_PAGES_PER_CLICK = readPositiveInt(
  process.env.MATCH_SYNC_MAX_PAGES_PER_CLICK,
  10
);

/**
 * Teto de detalhes baixados por clique. Quando há um buraco grande, salvamos
 * primeiro as partidas mais antigas que faltam (encostadas no histórico já
 * salvo); os próximos cliques vão completando em direção às mais recentes.
 */
export const MATCH_SYNC_MAX_DETAILS_PER_CLICK = readPositiveInt(
  process.env.MATCH_SYNC_MAX_DETAILS_PER_CLICK,
  100
);

/** Limite de partidas mantidas por jogador (equivalente ao limite da Riot). */
export const MATCH_CACHE_MAX_PER_PLAYER = readPositiveInt(
  process.env.MATCH_CACHE_MAX_PER_PLAYER,
  1000
);

/**
 * Janela de sobreposição do sync incremental. Rebusca os últimos 48h para
 * curar buracos causados por falhas de detalhe e pegar partidas que a Riot
 * ainda não havia publicado na execução anterior.
 */
export const MATCH_SYNC_OVERLAP_SECONDS = readPositiveInt(
  process.env.MATCH_SYNC_OVERLAP_SECONDS,
  48 * 60 * 60
);

/** Remakes/partidas muito curtas não entram nas estatísticas semanais. */
export const MIN_GAME_DURATION_SECONDS = readPositiveInt(
  process.env.MIN_GAME_DURATION_SECONDS,
  5 * 60
);

/**
 * Orçamento de tempo por jogador no cron noturno. Impede que um único jogador
 * com muitos detalhes pendentes consuma todo o tempo da função; o restante
 * fica no backlog e continua no próximo run.
 */
export const MATCH_SYNC_PLAYER_BUDGET_MS = readPositiveInt(
  process.env.MATCH_SYNC_PLAYER_BUDGET_MS,
  60_000
);
