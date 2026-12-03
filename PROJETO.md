# NaoAdulas.gg — Ranking de League of Legends

Documento de visão geral do projeto. Esta versão reflete as correções aplicadas na branch `fix/alta-prioridade-e-melhorias`.

---

## 1. Visão geral

O **NaoAdulas.gg** é uma aplicação web que exibe um **ranking privado de League of Legends** com base nos dados oficiais da **Riot Games API**. O sistema:

- Acompanha uma lista de jogadores cadastrada em `shared/tracked-players.json`.
- Sincroniza elo, divisão, PDL (LP), vitórias/derrotas e ícone de perfil no **Supabase**.
- Mostra o ranking ordenado por tier → divisão → PDL.
- Permite abrir o detalhe de um jogador (com URL compartilhável `/?puuid=...`) e navegar pelas partidas em páginas numeradas (10 por página) com KDA, dano, wards, CS, itens e os 10 participantes de cada time.
- Exibe um banner com quem está **em partida agora** (Spectator-V5) e um card de **weekly stats** (domingo a domingo, America/Sao_Paulo).
- Possui atualização manual pela interface e rotinas automáticas via cron da Vercel + agendador externo de 1 minuto.

Visual inspirado em sites como o LeagueStats: tema escuro, cards, medalhas para o pódio, tabela de ranking e histórico de partidas expansível.

---

## 2. Stack

| Camada | Tecnologia |
|---|---|
| Framework | **Next.js 14 (Pages Router)** |
| Linguagem | **TypeScript** (front-end e API) / **JavaScript ESM** (worker) |
| UI | React 18 com **estilos inline** + uma folha CSS global |
| Banco de dados | **Supabase** (PostgreSQL + client JS) |
| Fonte de dados | **Riot Games API** (Account-V1, Summoner-V4, League-V4, Match-V5 e Spectator-V5) |
| Imagens | **Data Dragon (DDragon)** para campeões/itens/ícones |
| Automação | **cron da Vercel** (`vercel.json`), **cron externo de 1 min** para live games e **worker Node** opcional (`node-cron`) |
| Deploy | Preparado para **Vercel** |

Não há Tailwind, biblioteca de componentes, gerenciador de estado externo, testes automatizados nem ESLint configurado.

---

## 3. Estrutura de diretórios

```
lol-ranking-pages-router/
├── pages/                        # Rotas Next.js (Pages Router)
│   ├── _app.tsx                  # Carrega o CSS global
│   ├── index.tsx                 # Ranking + detalhe do jogador (deep link ?puuid=)
│   └── api/
│       ├── ranking.ts            # GET  /api/ranking
│       ├── matches.ts            # GET/POST /api/matches
│       ├── weekly.ts             # GET  /api/weekly
│       ├── player.ts             # GET  /api/player
│       ├── update-ranking.ts     # POST /api/update-ranking (admin)
│       └── cron/
│           ├── update-ranking.ts # Ranking diário (00:00 BRT)
│           ├── sync-matches.ts   # Histórico noturno + weekly (04:00 BRT)
│           ├── weekly-stats.ts   # Recalcula a weekly (domingo)
│           └── live-games.ts     # Banner "em partida" (cron externo 1/min)
│
├── src/
│   ├── components/
│   │   ├── atoms/                # Button, Spinner, ícones, medalhas, badges
│   │   ├── layout/               # AppShell (tema) e AppHeader
│   │   ├── ranking/              # RankingView, RankingTable, RankingRow, GrinderCard, LiveGamesBanner, WeeklyCard
│   │   └── matches/              # PlayerDetailView, PlayerHero, MatchHistory, MatchCard...
│   ├── constants/                # ranking, theme, filas, limites de cache e região/plataforma padrão
│   ├── hooks/                    # useRanking, usePlayerMatches e useWeeklyStats
│   ├── lib/                      # formatters, ordenação, URLs de assets e TTL do live status
│   ├── server/
│   │   ├── auth/admin.ts         # requireAdmin e requireCron
│   │   ├── env.ts                # Leitura/validação de variáveis de ambiente
│   │   ├── handlers/             # Lógica compartilhada das rotas (ranking, matches, weekly, live)
│   │   ├── http/                 # sleep, rate limit, validação, concorrência
│   │   ├── mappers/              # Riot DTO / linha do banco -> modelo da aplicação
│   │   ├── ranking/              # Casos de uso: ranking, perfil, partidas, cache, sync, weekly, histórico de PDL
│   │   ├── riot/                 # Cliente HTTP, endpoints da Riot e rate limiter compartilhado
│   │   └── supabase/             # Client admin, sync_state, cron_runs
│   ├── services/                 # Chamadas fetch do front-end (adminClient incluso)
│   ├── styles/globals.css        # Reset, fundo, spinner, decoração de Halloween
│   └── types/                    # Tipos de jogador, partida e weekly
│
├── shared/tracked-players.json   # Lista de jogadores monitorados
├── supabase/migrations/          # hardening + estruturas dos cron jobs
├── worker/                       # Worker Node alternativo (fora do build do Next)
├── public/images/                # Ícones de tier, medalhas e fallback de Unranked
├── next.config.js
├── vercel.json                   # Crons diários da Vercel
├── tsconfig.json                 # Alias @/* -> ./src/*
└── package.json
```

---

## 4. Como a aplicação funciona

### 4.1 Front-end (uma página, duas "telas")

`pages/index.tsx` alterna entre dois estados via estado React e URL:

1. **Home** — `RankingView`
   - Banner `LiveGamesBanner` com quem está em partida agora (dados frescos por 3 min; clicar abre o jogador).
   - Coluna esquerda: `GrinderCard` com o jogador que tem mais partidas na temporada e estimativa de horas jogadas (28 min por partida) + `WeeklyCard` com o jogador que mais jogou na semana (domingo a domingo).
   - Coluna direita: `RankingTable` com colunas `#`, Invocador, Elo, PDL, V/D e Win Rate.
   - Erros de carregamento/atualização aparecem em um banner com botão **Tentar novamente**.
   - O ranking é recarregado em silêncio a cada 60s para manter o banner atualizado.
2. **Detalhe do jogador** — `PlayerDetailView`
   - `PlayerHero` com ícone, tier, divisão e PDL.
   - `MatchHistory` com cards expansíveis (`MatchCard`), que ao abrir mostram a tabela completa dos dois times (`MatchTeamTable`).

O detalhe usa a URL `/?puuid=...` (shallow routing):

- Compartilhar/atualizar a página mantém o jogador aberto.
- O botão "voltar" do navegador volta ao ranking.
- O logo também limpa o parâmetro.

Os dados vêm de três hooks:

- **`useRanking`**: busca `GET /api/ranking`, calcula o "grinder", expõe `error` e `updateRanking` (POST autenticado em `/api/update-ranking` seguido de recarga). Também faz polling silencioso de 60s.
- **`usePlayerMatches`**: controla a navegação/URL, busca o histórico paginado ao clicar em um jogador, troca de página (1, 2, 3...), permite atualizar (`POST /api/matches`) e alterna o card expandido. Erros de carregamento inicial ficam visíveis na tela.
- **`useWeeklyStats`**: busca `GET /api/weekly` e atualiza a cada 5 min.

### 4.2 Serviços do front-end

| Função | Endpoint | Comportamento |
|---|---|---|
| `fetchRanking()` | `GET /api/ranking` | Lê o ranking do Supabase |
| `triggerRankingUpdate()` | `POST /api/update-ranking` | Força sincronização com a Riot (admin) |
| `fetchPlayerMatches(puuid, region, page)` | `GET /api/matches` | Lê uma página do histórico salvo no Supabase |
| `refreshPlayerMatches(puuid)` | `POST /api/matches` | Compara com a Riot, salva novas partidas e devolve a página 1 (admin) |
| `useWeeklyStats()` | `GET /api/weekly` | Weekly stats da semana atual/anterior |

`adminClient.ts` envia `Authorization: Bearer <ADMIN_API_SECRET>` quando a senha está em `sessionStorage`. Se o servidor responder 401, o usuário é solicitado uma vez a informar a senha.

---

## 5. API interna

### `GET /api/ranking`
- Rate limit: 60 req/min por IP.
- Lê `players` no Supabase e ordena por tier, divisão e PDL.
- `updatedAt` vem da tabela `sync_state` (chave `ranking`); se a tabela não existir, usa o maior `players.updated_at` como fallback. Nunca usa o horário da requisição.
- Se nunca houve sincronização, `updatedAt` é `null` e a interface mostra “Ainda não sincronizado”.
- Resposta: `{ players: ProcessedPlayer[], updatedAt: string | null }`.

### `POST /api/update-ranking` (admin)
- Aceita apenas POST.
- Exige admin (`ADMIN_API_SECRET`) ou requisição same-origin quando o secret não está configurado.
- Sincroniza cada jogador de `shared/tracked-players.json`:
  1. `Account-V1` → `puuid`.
  2. `Summoner-V4` + `League-V4` em paralelo → ícone, `summonerId` e entrada de **Ranked Solo 5x5**.
  3. `upsert` em `players` com `onConflict: puuid`.
- Falhas são isoladas por jogador; um erro não interrompe os demais.
- Se a League-V4 falhar, o jogador é **pulado** para não sobrescrever o elo com `UNRANKED`.
- Respeita `SYNC_TIME_BUDGET_MS` (padrão 45s) e retorna um resumo `{ synced, failed, skipped, durationMs, errors }`.

### `GET|POST /api/matches?puuid=...&region=americas&page=1`
- Rate limit: 30 req/min por IP.
- Valida `puuid`, `region` e `page`.
- **GET**: devolve a página pedida do histórico salvo. Na página 1, se o cache estiver vazio ou velho (`MATCH_CACHE_TTL_SECONDS`, padrão 300s), sincroniza; páginas seguintes leem apenas o Supabase. Se a Riot falhar e existir cache, devolve a página marcada como `stale`.
- **POST**: exige admin e descobre partidas desde a última sincronização menos a janela de sobreposição (`MATCH_SYNC_OVERLAP_SECONDS`, padrão 48h). Isso cura buracos de detalhes que falharam e pega partidas publicadas com atraso. Sem `sync_state`, cai no comportamento legado de descer até o primeiro `match_id` já salvo. Há teto de páginas e de detalhes por clique; o restante fica registrado como backlog em `sync_state`.
- Somente partidas **Ranqueada Solo/Duo** (`queueId = 420`) são salvas.
- No máximo **1000 partidas por jogador**; a poda remove as mais antigas.
- Detalhes das partidas ausentes são baixados com concorrência limitada (3), reduzindo o tempo total.
- Resposta: `{ matches, page, totalPages, total, source?, syncedAt?, stale?, warning? }`.
- Páginas de 10 partidas por padrão (`MATCH_PAGE_SIZE`).

### `GET /api/weekly`
- Rate limit: 60 req/min por IP.
- Lê `weekly_stats` já agregada (não chama a Riot).
- Devolve `{ current, previous, source }`, com `weekStart`, `stats`, totais e destaques (`topGames`, `topWins`, `topLosses`).
- Semana calculada em `America/Sao_Paulo`, de domingo 00:00 a domingo 00:00.

### `GET /api/player?gameName=...&tagLine=...&region=...&platform=...`
- Rate limit: 20 req/min por IP.
- Valida método, parâmetros, região e plataforma.
- Consulta a Riot em tempo real e devolve um `ProcessedPlayer`.
- Em erro da Riot, devolve snapshot com `status: "ERROR"`; erros inesperados viram 502.

### `GET|POST /api/cron/update-ranking` (cron)
- Mesma lógica de sincronização, via handler compartilhado.
- Quando `CRON_SECRET` existe, exige `Authorization: Bearer <CRON_SECRET>` (a Vercel envia automaticamente).
- Sem `CRON_SECRET`, aceita a chamada com rate limit para não quebrar o cron.
- Registra cada execução em `cron_runs` e grava snapshot de elo/PDL em `player_rank_history`.

### `GET|POST /api/cron/sync-matches` (cron)
- Roda de madrugada (04:00 BRT).
- Percorre os jogadores a partir de um cursor persistido, com orçamento de tempo (`MATCH_SYNC_BUDGET_MS`, padrão 240s) e teto por jogador (`MATCH_SYNC_PLAYER_BUDGET_MS`, padrão 60s).
- Se o orçamento acabar, salva o próximo jogador no cursor e o run seguinte continua dali.
- Se o teto por jogador acabar, o restante fica registrado como backlog (`matches:backlog:<puuid>`) e continua no próximo run.
- Falha em um jogador não interrompe os demais; ele entra como pendente/parcial.
- No fim, recalcula `weekly_stats` da semana atual e da anterior.
- `maxDuration: 300`.

### `GET|POST /api/cron/weekly-stats` (cron)
- Roda domingo 00:01 BRT.
- Não chama a Riot: recalcula a weekly a partir de `player_matches`.
- Serve como rede de segurança caso o sync noturno de sábado falhe.

### `GET|POST /api/cron/live-games` (cron externo)
- Deve ser chamado a cada 1 minuto (Vercel Hobby não permite essa frequência).
- Consulta o Spectator-V5 por jogador com timeout curto e sem retry.
- HTTP 200 → grava `is_online`, `current_game_id`, `game_start_time`, `live_checked_at`.
- HTTP 404 → limpa o estado.
- Outros erros → não alteram o estado; a UI expira pelo `live_checked_at` (TTL de 3 min).
- `maxDuration: 30`.

---

## 6. Integração com a Riot

`src/server/riot/client.ts` centraliza o `fetch` com o header `X-Riot-Token` e monta URLs:

- **Regional** (`americas`, `asia`, `europe`, `sea`): Account-V1 e Match-V5.
- **Plataforma** (`br1`, `na1`, ...): Summoner-V4, League-V4 e Spectator-V5.

O cliente agora tem:

- **Timeout** de 10s por requisição (`AbortSignal.timeout`).
- **Retry** para 429, 5xx e falhas de rede (até 3 tentativas).
- **Backoff exponencial** com jitter e respeito ao header `Retry-After`.
- **Rate limiter por processo** (`rateLimiter.ts`): 100 req/2 min por padrão, configurável por `RIOT_REQUESTS_PER_WINDOW` e `RIOT_RATE_WINDOW_MS`. Evita rajadas que estouram o limite de chaves pessoais/dev.

Endpoints usados:

| Módulo | Endpoint |
|---|---|
| `account.ts` | `/riot/account/v1/accounts/by-riot-id/{gameName}/{tagLine}` |
| `summoner.ts` | `/lol/summoner/v4/summoners/by-puuid/{puuid}` |
| `league.ts` | `/lol/league/v4/entries/by-puuid/{puuid}` |
| `matches.ts` | `/lol/match/v5/matches/by-puuid/{puuid}/ids?count=10&queue=420` (aceita `start`, `startTime` e `endTime`) e `/lol/match/v5/matches/{matchId}` |
| `spectator.ts` | `/lol/spectator/v5/active-games/by-summoner/{puuid}` (partidas ao vivo, timeout de 2,5s e sem retry) |

Delays entre chamadas: **250 ms** entre jogadores e **100 ms** entre partidas. Summoner e League são buscados em paralelo por jogador.

> Riot usa **segundos** em `startTime`/`endTime`; `gameCreation` no banco está em **milissegundos**. A conversão fica em `syncMatches.ts` e `weeklyStats.ts`.

---

## 7. Modelo de dados (Supabase)

O schema real do banco está documentado em `DATABASE.md`. A organização final usa estas tabelas:

| Tabela | Papel |
|---|---|
| `players` | Ranking materializado (uma linha por jogador) + estado ao vivo |
| `player_matches` | Cache das partidas recentes (com colunas derivadas para agregação) |
| `sync_state` | Horário do ranking, TTL do cache e cursores dos jobs |
| `weekly_stats` | Agregado semanal por jogador (domingo a domingo) |
| `player_rank_history` | Snapshots de elo/PDL (base para a v2) |
| `cron_runs` | Heartbeat e histórico dos jobs |

As migrations são:

```text
supabase/migrations/20261202000000_hardening.sql
supabase/migrations/20261203000000_cron_jobs.sql
```

A primeira cria `sync_state`, adiciona `region`/`platform`, normaliza `players`, cria índices/CHECKs/trigger e remove as estruturas legadas `matches` e `ranking_meta`.

A segunda adiciona `live_checked_at`, as colunas derivadas de `player_matches`, `sync_state.value` e as três tabelas novas. Ela também zera o estado ao vivo legado (que podia ficar preso em `true`) antes do primeiro run do cron de 1 minuto.

### Tabela `players`

| Coluna | Tipo esperado | Observação |
|---|---|---|
| `id` | uuid, PK | `gen_random_uuid()` |
| `puuid` | varchar, **unique** | Chave de conflito do upsert |
| `game_name` / `tag_line` | varchar | |
| `riot_id` | varchar | `game_name#tag_line` |
| `region` | varchar(20) | `americas`, `asia`, `europe` ou `sea` |
| `platform` | varchar(20) | `br1`, `na1`, ... |
| `summoner_id` | varchar | |
| `profile_icon_id` | integer | |
| `tier` | varchar | `CHALLENGER` ... `IRON`, `UNRANKED` |
| `rank` | varchar | `I` a `IV` |
| `league_points` | integer | PDL; CHECK `>= 0` |
| `wins` / `losses` | integer | CHECK `>= 0` |
| `win_rate` | numeric | 0–100; a leitura mostra `—` sem partidas |
| `is_online` | boolean | `true` quando o Spectator-V5 confirmou partida ativa |
| `live_checked_at` | timestamptz | Última checagem definitiva do Spectator-V5 (TTL de 3 min) |
| `current_game_id` | varchar | Id da partida em andamento |
| `game_start_time` | bigint | Timestamp do início |
| `created_at` / `updated_at` | timestamptz | `updated_at` mantido por trigger |

> `is_online` é um nome legado: significa **“está em partida”**, não presença online. O sync do ranking não sobrescreve esses campos.

### Tabela `player_matches`

| Coluna | Tipo esperado | Observação |
|---|---|---|
| `puuid` | text | Parte da chave composta |
| `match_id` | text | Parte da chave composta |
| `game_creation` | bigint | Usado para ordenar, podar e filtrar a semana (milissegundos) |
| `player_win` | boolean | Derivado do JSON; usado na weekly |
| `queue_id` | integer | Derivado do JSON; 420 = Solo/Duo |
| `game_duration` | integer | Derivado do JSON; remakes (< 300s) não contam |
| `data` | jsonb | `MatchSummary` completo |
| `created_at` | timestamptz | Criação da linha |

Chave única composta: `(puuid, match_id)`. Índice de leitura/poda: `(puuid, game_creation desc)`. Índice parcial `(puuid, game_creation) where queue_id = 420` atende a weekly. O app mantém no máximo `MATCH_CACHE_MAX_PER_PLAYER` (padrão 1000) partidas por jogador.

### Tabela `sync_state`

| Coluna | Tipo | Observação |
|---|---|---|
| `key` | text, PK | `ranking`, `matches:<puuid>`, `matches:bulk`, `live-games`... |
| `synced_at` | timestamptz | Última sincronização bem-sucedida |
| `value` | text | Valor auxiliar (cursor `matches:bulk:cursor`, backlog `matches:backlog:<puuid>`) |

Usada para o TTL do cache de partidas, para o `updatedAt` real do ranking e para os cursores dos jobs. A migration semeia `ranking` com o maior `players.updated_at` existente. Se a tabela não existir, o app funciona em modo fallback.

### Tabela `weekly_stats`

| Coluna | Tipo | Observação |
|---|---|---|
| `week_start` | date, PK | Domingo 00:00 em America/Sao_Paulo |
| `puuid` | text, PK | Jogador |
| `riot_id` | text | Nome exibido |
| `games` / `wins` / `losses` | integer | Somente Solo/Duo, sem remakes |
| `lp_start` / `lp_end` / `lp_delta` | integer | Reservados para a v2 |
| `is_partial` | boolean | `true` quando algum sync do jogador falhou |
| `updated_at` | timestamptz | Mantido por trigger |

A weekly é **recalculada** a partir de `player_matches` (nunca incrementada por partida). Reprocessar a mesma partida não infla os números.

### Tabela `player_rank_history`

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | bigint, PK | Identity |
| `puuid` | text | Jogador |
| `captured_at` | timestamptz | Momento do snapshot |
| `tier` / `rank` | text | Elo e divisão |
| `league_points` | integer | PDL |
| `wins` / `losses` | integer | V/D no momento |

O sync do ranking só insere uma linha quando o elo/PDL realmente muda. É a base do `lp_delta` da v2.

### Tabela `cron_runs`

| Coluna | Tipo | Observação |
|---|---|---|
| `id` | bigint, PK | Identity |
| `job` | text | `update-ranking`, `sync-matches`, `weekly-stats` |
| `started_at` / `finished_at` | timestamptz | Janela da execução |
| `status` | text | `running`, `success`, `partial`, `error` |
| `message` | text | Resumo curto |
| `duration_ms` | integer | Duração |
| `stats` | jsonb | Resumo detalhado |

O in-game usa `players.live_checked_at` como heartbeat. Tabelas ausentes não derrubam os jobs: eles logam um aviso e seguem.

---

## 8. Estratégia de cache

- O ranking é materializado em `players`; a leitura é sempre no Supabase e a home faz polling silencioso de 60s.
- O histórico usa cache em `player_matches`, ordenado por `(game_creation desc, match_id desc)` e limitado a 1000 partidas por jogador:
  - `GET` devolve uma página do cache; na página 1, se ele estiver vazio/velho, sincroniza desde a última execução menos 48h;
  - `POST` (botão "Atualizar histórico") força a mesma janela com tetos de páginas/detalhes por clique;
  - o que não couber no teto fica como backlog em `sync_state` e é retomado no próximo clique/run;
  - a interface navega por páginas numeradas (1, 2, 3...), sem "Carregar mais".
- Detalhes completos de cada partida são armazenados como JSON (`data`), com `player_win`, `queue_id` e `game_duration` duplicados em colunas para agregação rápida.
- `weekly_stats` é derivada de `player_matches` e recalculada pelo cron noturno e pelo cron de domingo.
- O estado “em partida” vive em `players` e só é considerado válido por 3 minutos.
- Imagens vêm do DDragon fixado na versão **14.23.1** (`src/lib/riotAssets.ts`).
- Jogadores sem tier usam o fallback `public/images/Rank=Unranked.svg` (antes usavam Silver por engano).

---

## 9. Variáveis de ambiente

### Aplicação Next.js (`.env.local`)

```env
RIOT_API_KEY=RGAPI-...
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_URL=https://SEU-PROJETO.supabase.co   # opcional (fallback: NEXT_PUBLIC_SUPABASE_URL)
```

Recomendadas em produção:

```env
ADMIN_API_SECRET=uma-senha-forte        # protege /api/update-ranking e POST /api/matches
CRON_SECRET=outra-senha-forte           # valida o cron da Vercel
```

Ajustes opcionais:

```env
MATCH_CACHE_TTL_SECONDS=300             # TTL do cache de partidas
MATCH_CACHE_MAX_PER_PLAYER=1000          # limite de partidas por jogador
MATCH_PAGE_SIZE=10                      # partidas por página na interface
MATCH_SYNC_PAGE_SIZE=100                # IDs por requisição na Riot
MATCH_SYNC_MAX_PAGES_PER_CLICK=10       # teto de páginas por sincronização
MATCH_SYNC_MAX_DETAILS_PER_CLICK=100    # teto de detalhes baixados por clique
MATCH_SYNC_OVERLAP_SECONDS=172800        # janela de 48h rebuscada pelo cron noturno
MATCH_SYNC_BUDGET_MS=240000             # orçamento do cron noturno (função: 300s)
MATCH_SYNC_PLAYER_BUDGET_MS=60000       # teto por jogador; o resto continua no próximo run
MIN_GAME_DURATION_SECONDS=300           # remakes abaixo disso não contam na weekly
SYNC_TIME_BUDGET_MS=45000               # orçamento de tempo do sync de ranking
RIOT_REQUESTS_PER_WINDOW=100            # limite da Riot (chave pessoal/dev)
RIOT_RATE_WINDOW_MS=120000              # janela do limite (2 min)
NEXT_PUBLIC_DEFAULT_REGION=americas
NEXT_PUBLIC_DEFAULT_PLATFORM=br1
```

> ⚠️ **Atenção:** existem chaves reais nos arquivos `.env.local` e `worker/.env` desta máquina. Ambos estão cobertos pelo `.gitignore` e não aparecem no histórico do Git, mas **não devem ser versionados, compartilhados ou colados em issues**. Recomenda-se rotacionar as chaves se houver qualquer suspeita de vazamento.

---

## 10. Como executar

```bash
# 1. Dependências
npm install

# 2. Ambiente (criar .env.local com as chaves)
#    RIOT_API_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

# 3. Migrations (recomendadas)
#    supabase/migrations/20261202000000_hardening.sql
#    supabase/migrations/20261203000000_cron_jobs.sql

# 4. Desenvolvimento
npm run dev        # http://localhost:3000

# 5. Build de produção
npm run build
npm start
```

### Worker opcional

```bash
cd worker
npm install
npm start
```

No estado atual, `worker/index.js` apenas inicializa e imprime uma mensagem: o agendamento com `node-cron` está **comentado**. Os jobs existentes são:

- `updateDailyRanking()` — lógica de sincronização do ranking.
- `checkLiveGames()` — marca `is_online`, `current_game_id` e `game_start_time` via Spectator-V5. **Não está agendado nem importado** no bootstrap.

---

## 11. Deploy

`vercel.json` agenda:

```json
{
  "crons": [
    { "path": "/api/cron/update-ranking", "schedule": "0 3 * * *" },
    { "path": "/api/cron/sync-matches", "schedule": "0 7 * * *" },
    { "path": "/api/cron/weekly-stats", "schedule": "1 3 * * 0" }
  ]
}
```

- **03:00 UTC (00:00 BRT)** — ranking.
- **07:00 UTC (04:00 BRT)** — histórico + weekly.
- **Domingo 03:01 UTC (00:01 BRT)** — weekly isolada.

A Vercel Hobby só permite cron 1x/dia e com precisão de até ±59 min. O job de
partidas ao vivo (1/min) fica em um agendador externo, como o cron-job.org:

```text
URL:    https://SEU-APP.vercel.app/api/cron/live-games
Método: GET
Header: Authorization: Bearer <CRON_SECRET>
Intervalo: 1 minuto
Timeout: 30s
```

As rotas declaram `maxDuration: 300` (sync noturno), `60` (weekly) e `30`
(live games), respeitando os limites do plano. O sync noturno usa orçamento
interno menor que o limite da função para fechar o `cron_runs` e salvar o cursor
antes de ser encerrado.

---

## 12. Ordenação e regras de negócio

- **Tiers** (do melhor para o pior): Challenger, Grandmaster, Master, Diamond, Emerald, Platinum, Gold, Silver, Bronze, Iron, Unranked, Unavailable (`src/constants/ranking.ts`).
- **Divisões**: I > II > III > IV.
- **Desempate**: PDL (maior primeiro).
- **Win rate**: `wins / (wins + losses) * 100`, com uma casa decimal. Jogadores sem partidas exibem `—`, não `0%`.
- **Grinder**: jogador com maior `wins + losses`; horas estimadas = `total de jogos × 28 min / 60`.
- **Perfil**: usa apenas a fila `RANKED_SOLO_5x5`.
- **Região/plataforma padrão**: `americas` / `br1`, configuráveis por env.

---

## 13. Status dos pontos de atenção

### Corrigidos nesta branch

| # | Item | Como foi corrigido |
|---|---|---|
| 1 | Rotas administrativas sem autenticação | `requireAdmin` com `ADMIN_API_SECRET` ou fallback same-origin + rate limit |
| 2 | Cron sem validação | `requireCron` valida `CRON_SECRET` (a Vercel envia o header) |
| 3 | Sync abortava no primeiro erro | `try/catch` por jogador + resumo de falhas |
| 4 | `league.ok` ignorado | Jogador é pulado quando League-V4 falha |
| 5 | Upsert sem checagem | Erro do Supabase agora é lançado e contabilizado |
| 6 | Sem retry/backoff | Timeout + 3 tentativas + backoff + `Retry-After` no cliente Riot |
| 7 | Risco de timeout | `maxDuration` por rota, orçamento configurável no sync, concorrência 3 nas partidas e cursor no job noturno |
| 12 | Cache sem TTL | `sync_state` + `MATCH_CACHE_TTL_SECONDS` (fallback: sincroniza sempre) |
| 13 | `player_matches` sem limite | Poda automática mantendo as 1000 mais recentes |
| 14 | `/api/player` frágil | Validação, rate limit, `try/catch` e status 502 |
| 15 | Sem validação de parâmetros | `normalizePuuid`, `normalizeRegion`, `normalizePlatform` |
| 16 | Rotas de update duplicadas | Lógica extraída para `runRankingSync` |
| 17 | Detalhe sem URL | Deep link `/?puuid=...` com histórico/voltar do navegador |
| 18 | Erro só no console | Banner de erro no ranking e mensagem no histórico |
| 19 | `P/Abate 41%` fixo | Participação em abates calculada por time |
| 20 | `Ranqueada Solo/Duo` fixo | `queueId` mapeado para o nome real da fila |
| 21 | Unranked com ícone Silver | Fallback `Rank=Unranked.svg` |
| 23 | `updatedAt` incorreto | Horário real via `sync_state` (fallback `players.updated_at`), sem carimbar o horário da requisição |
| 24 | Região fixa no client | `NEXT_PUBLIC_DEFAULT_REGION` / `NEXT_PUBLIC_DEFAULT_PLATFORM` |
| 25 | `win_rate` 0 vs null | Banco mantém 0; leitura exibe `—` quando não há partidas |
| 26 | Sem schema versionado | Migration em `supabase/migrations/` |
| 27 | Sem SEO básico | `<Head>` com título e descrição |
| 34 | Acessibilidade das linhas | Linhas focáveis e acionáveis por Enter/Espaço |
| 38 | Colisão de nome `RankingView` | Tipo renomeado para `RankingScreen` |

### Ainda pendentes (fora do escopo desta rodada)

| # | Item | Observação |
|---|---|---|
| 8 | Segredos em texto plano | Ignorado a pedido; recomenda-se rotacionar e criar `.env.example` |
| 9 | Worker inativo | Continua fora do deploy; a checagem ao vivo agora roda em `/api/cron/live-games` com cron externo |
| 10 | `is_online` pode ficar preso | **Resolvido no app**: `live_checked_at` + TTL de 3 min fazem o banner expirar; 404 limpa o estado |
| 11 | Lógica duplicada Next × worker | Refatoração para pacote compartilhado (worker segue sem uso) |
| 22 | Lista de jogadores importada no build | Alterar `tracked-players.json` exige redeploy; solução ideal é tabela no Supabase |
| 28 | Uso extensivo de `any` | Refatorar tipos da Riot e mappers |
| 29 | README incompleto | Atualizado com env vars e migration |
| 30 | DDragon fixo em 14.23.1 | Automatizar versão ou usar CommunityDragon |
| 31 | Next.js 14.1 | Revisar updates de segurança (build atual usa 14.2.35) |
| 32 | `<img>` sem otimização | Avaliar `next/image` ou lazy loading |
| 33 | SEO/OG/favicon | Título/descrição adicionados; faltam favicon e Open Graph |
| 35 | Estilos inline | Migrar para CSS Modules/Tailwind |
| 36 | Histórico fixo em 10 | **Resolvido**: paginação numerada, 1000 partidas no cache, somente Solo/Duo |
| 37 | Emoji de Halloween fixo | Decisão de produto |
| 39 | Versões divergentes de `node-cron` | Worker (fora do escopo) |
| 40 | Chave de dev da Riot expira em 24h | Operacional |
| 41 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` sem uso | Pode ser removida se continuar sem uso |

---

## 14. Resumo do fluxo

```
[Usuário]
   │  abre /
   ▼
[Next.js pages/index.tsx]
   │  GET /api/ranking  (rate limit)
   ▼
[Supabase: players] ◄──── upsert ──── [syncTrackedPlayers]
                                            │
                                            ▼
                                    [Riot API: Account, Summoner, League]
                                    (retry/backoff + timeout)

[Usuário clica em um jogador]  ──► URL /?puuid=...
   │  GET /api/matches?puuid=...
   ▼
[sync_state: TTL] ──fresco──► [player_matches] ──► UI
   │
   └──velho/vazio──► [Riot Match-V5] ──► salva + poda ──► UI

[Vercel Cron 03:00 UTC] ──► GET /api/cron/update-ranking
                              (Authorization: Bearer CRON_SECRET)
                                   └──► runRankingSync ──► [player_rank_history]

[Vercel Cron 07:00 UTC] ──► GET /api/cron/sync-matches
                              (cursor + orçamento)
                                   ├──► [Riot Match-V5] ──► [player_matches]
                                   └──► recalcula ──► [weekly_stats]

[Cron externo 1/min] ──► GET /api/cron/live-games
                              └──► [Spectator-V5] ──► [players: live_checked_at]

[Usuário abre a home] ──► GET /api/ranking (banner "em partida" + ranking)
                      └─► GET /api/weekly  (card semanal)
```

---

*Documento atualizado após as correções da branch `fix/alta-prioridade-e-melhorias`.*
