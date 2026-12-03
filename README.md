# League of Legends Ranking (Pages Router)

Ranking privado de League of Legends construído com Next.js (Pages Router), Supabase e Riot Games API. Exibe elo, PDL, win rate, o jogador com mais partidas e o histórico detalhado das últimas partidas.

## Como executar

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Crie o arquivo `.env.local` na raiz:

   ```env
   RIOT_API_KEY=RGAPI-SEU-TOKEN-AQUI
   NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=SUA-SERVICE-ROLE-KEY
   ```

   Opcionais (recomendados em produção):

   ```env
   # Protege as rotas administrativas. Quando definido, o front-end pede a
   # senha uma vez e a guarda em sessionStorage.
   ADMIN_API_SECRET=uma-senha-forte

   # A Vercel envia automaticamente "Authorization: Bearer <CRON_SECRET>"
   # nas execuções do cron quando esta variável existe.
   CRON_SECRET=outra-senha-forte

   # Ajustes de cache/sincronização (valores padrão entre parênteses)
   MATCH_CACHE_TTL_SECONDS=300
   MATCH_CACHE_MAX_PER_PLAYER=1000
   MATCH_PAGE_SIZE=10
   MATCH_SYNC_PAGE_SIZE=100
   MATCH_SYNC_MAX_PAGES_PER_CLICK=10
   MATCH_SYNC_MAX_DETAILS_PER_CLICK=100
   MATCH_SYNC_OVERLAP_SECONDS=172800   # janela de 48h rebuscada pelo cron noturno
   MATCH_SYNC_BUDGET_MS=240000         # orçamento do cron noturno (limite da função: 300s)
   MATCH_SYNC_PLAYER_BUDGET_MS=60000   # teto por jogador; o resto fica para o próximo run
   MIN_GAME_DURATION_SECONDS=300       # partidas menores (remakes) não contam na weekly
   SYNC_TIME_BUDGET_MS=45000

   # Limite da Riot (chave pessoal/dev = 100 req/2 min). Ajuste se usar chave de produção.
   RIOT_REQUESTS_PER_WINDOW=100
   RIOT_RATE_WINDOW_MS=120000

   # Região/plataforma padrão (padrão: americas / br1)
   NEXT_PUBLIC_DEFAULT_REGION=americas
   NEXT_PUBLIC_DEFAULT_PLATFORM=br1
   ```

3. Rode as migrations no SQL Editor do Supabase, nesta ordem:

   ```
   supabase/migrations/20261202000000_hardening.sql
   supabase/migrations/20261203000000_cron_jobs.sql
   ```

   A primeira cria a tabela `sync_state` (horário dedicado da última
   sincronização do ranking e TTL do cache de partidas), adiciona
   `region`/`platform` em `players`, normaliza colunas, cria índices/CHECKs/
   trigger, habilita RLS e remove as estruturas legadas `matches` e
   `ranking_meta`.

   A segunda prepara os cron jobs: `players.live_checked_at`, colunas
   derivadas em `player_matches` (`player_win`, `queue_id`, `game_duration`),
   cursor em `sync_state.value`, `weekly_stats`, `player_rank_history` e
   `cron_runs`. Também zera o estado ao vivo antigo para não exibir banner
   fantasma antes do primeiro run.

   Sem as migrations o app continua funcionando: o cache de partidas
   sincroniza sempre, o horário do ranking usa `players.updated_at` como
   fallback e os jobs pulam as tabelas ausentes com aviso no log.

4. Inicie o projeto:

   ```bash
   npm run dev
   ```

5. Acesse `http://localhost:3000`.

## Scripts

```bash
npm run dev     # desenvolvimento
npm run build   # build de produção
npm start       # servidor de produção
```

## API

| Rota | Método | Proteção | Descrição |
|---|---|---|---|
| `/api/ranking` | GET | rate limit | Ranking salvo no Supabase |
| `/api/matches?puuid=...&region=americas` | GET | rate limit | Cache-first com TTL (sincroniza se vazio/velho) |
| `/api/matches?puuid=...&region=americas` | POST | admin | Força atualização na Riot |
| `/api/weekly` | GET | rate limit | Weekly stats (semana atual e anterior) |
| `/api/update-ranking` | POST | admin | Sincroniza o ranking |
| `/api/cron/update-ranking` | GET/POST | cron secret | Ranking diário (Vercel) |
| `/api/cron/sync-matches` | GET/POST | cron secret | Histórico noturno + weekly (Vercel) |
| `/api/cron/weekly-stats` | GET/POST | cron secret | Recalcula a weekly (Vercel, domingo) |
| `/api/cron/live-games` | GET/POST | cron secret | Banner "em partida" (cron externo, 1/min) |
| `/api/player?gameName=...&tagLine=...` | GET | rate limit | Perfil em tempo real na Riot |

Quando `ADMIN_API_SECRET` está configurado, chame as rotas administrativas com:

```bash
curl -X POST https://seu-app.vercel.app/api/update-ranking \
  -H "Authorization: Bearer $ADMIN_API_SECRET"
```

Sem `ADMIN_API_SECRET`, as rotas administrativas aceitam apenas requisições
same-origin (a interface continua funcionando) e aplicam rate limit.

## Cron jobs

| Job | Agenda | O que faz |
|---|---|---|
| `/api/cron/update-ranking` | `0 3 * * *` UTC (00:00 BRT) | Sincroniza elo/PDL dos jogadores e grava um snapshot em `player_rank_history` |
| `/api/cron/sync-matches` | `0 7 * * *` UTC (04:00 BRT) | Percorre o histórico com orçamento/cursor e recalcula `weekly_stats` |
| `/api/cron/weekly-stats` | `1 3 * * 0` UTC (domingo 00:01 BRT) | Recalcula a semana atual e a anterior sem chamar a Riot |
| `/api/cron/live-games` | a cada 1 minuto (externo) | Spectator-V5 → `is_online`, `current_game_id`, `game_start_time` |

Os três primeiros estão em `vercel.json`. A Vercel Hobby só permite cron 1x/dia
e com precisão de até ±59 min; por isso o job de 1 minuto precisa de um
agendador externo, como o [cron-job.org](https://cron-job.org):

1. Crie um cron com intervalo de 1 minuto para
   `https://SEU-APP.vercel.app/api/cron/live-games`.
2. Adicione o header `Authorization: Bearer <CRON_SECRET>`.
3. Use timeout de 30s. O job consulta 9 jogadores em sequência e usa timeout
   curto (2,5s) por requisição para caber nessa janela.

O banner da home só considera o estado fresco por 3 minutos
(`LIVE_STATUS_TTL_MS`). Se o agendador parar, o banner desaparece sozinho em vez
de ficar preso.

O sync noturno usa um cursor em `sync_state` (`matches:bulk:cursor`): se o
orçamento acabar no meio da lista, o próximo run continua do jogador pendente.
Ele rebusca uma janela de sobreposição de 48h para curar buracos de detalhes que
falharam e aplica um teto de tempo por jogador (`MATCH_SYNC_PLAYER_BUDGET_MS`),
para um jogador com muito backlog não consumir a função inteira. A weekly é
sempre **recalculada** a partir de `player_matches`, nunca incrementada por
partida — assim reprocessar a mesma partida não infla os números.

O limite de requisições da Riot é aplicado por processo em
`src/server/riot/rateLimiter.ts` (padrão 100 req/2 min, configurável).

## Deep link de jogador

O detalhe de um jogador fica em `/?puuid=...`, permitindo compartilhar o link,
atualizar a página e usar o botão voltar do navegador.

## Worker

A pasta `worker/` contém uma alternativa Node para sincronização diária e
detecção de partidas ao vivo. Ela está fora do build do Next e não é necessária
para o deploy na Vercel.
