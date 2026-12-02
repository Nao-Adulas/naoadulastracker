# NaoAdulas.gg — Ranking de League of Legends

Documento de visão geral do projeto. Esta versão reflete as correções aplicadas na branch `fix/alta-prioridade-e-melhorias`.

---

## 1. Visão geral

O **NaoAdulas.gg** é uma aplicação web que exibe um **ranking privado de League of Legends** com base nos dados oficiais da **Riot Games API**. O sistema:

- Acompanha uma lista de jogadores cadastrada em `shared/tracked-players.json`.
- Sincroniza elo, divisão, PDL (LP), vitórias/derrotas e ícone de perfil no **Supabase**.
- Mostra o ranking ordenado por tier → divisão → PDL.
- Permite abrir o detalhe de um jogador (com URL compartilhável `/?puuid=...`) e ver as **10 partidas mais recentes**, incluindo KDA, dano, wards, CS, itens e os 10 participantes de cada time.
- Possui atualização manual pela interface e rotina automática via cron da Vercel.

Visual inspirado em sites como o LeagueStats: tema escuro, cards, medalhas para o pódio, tabela de ranking e histórico de partidas expansível.

---

## 2. Stack

| Camada | Tecnologia |
|---|---|
| Framework | **Next.js 14 (Pages Router)** |
| Linguagem | **TypeScript** (front-end e API) / **JavaScript ESM** (worker) |
| UI | React 18 com **estilos inline** + uma folha CSS global |
| Banco de dados | **Supabase** (PostgreSQL + client JS) |
| Fonte de dados | **Riot Games API** (Account-V1, Summoner-V4, League-V4, Match-V5 e Spectator-V5 no worker) |
| Imagens | **Data Dragon (DDragon)** para campeões/itens/ícones |
| Automação | **cron da Vercel** (`vercel.json`) e **worker Node** opcional (`node-cron`) |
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
│       ├── player.ts             # GET  /api/player
│       ├── update-ranking.ts     # POST /api/update-ranking (admin)
│       └── cron/update-ranking.ts# GET/POST /api/cron/update-ranking (cron secret)
│
├── src/
│   ├── components/
│   │   ├── atoms/                # Button, Spinner, ícones, medalhas, badges
│   │   ├── layout/               # AppShell (tema) e AppHeader
│   │   ├── ranking/              # RankingView, RankingTable, RankingRow, GrinderCard...
│   │   └── matches/              # PlayerDetailView, PlayerHero, MatchHistory, MatchCard...
│   ├── constants/                # ranking, theme, filas e região/plataforma padrão
│   ├── hooks/                    # useRanking e usePlayerMatches
│   ├── lib/                      # formatters, ordenação e URLs de assets
│   ├── server/
│   │   ├── auth/admin.ts         # requireAdmin e requireCron
│   │   ├── env.ts                # Leitura/validação de variáveis de ambiente
│   │   ├── handlers/rankingSync.ts # Lógica compartilhada das rotas de sync
│   │   ├── http/                 # sleep, rate limit, validação, concorrência
│   │   ├── mappers/              # Riot DTO / linha do banco -> modelo da aplicação
│   │   ├── ranking/              # Casos de uso: ranking, perfil, partidas, cache, sync
│   │   ├── riot/                 # Cliente HTTP (retry/backoff) e endpoints da Riot
│   │   └── supabase/             # Client admin e estado de sincronização
│   ├── services/                 # Chamadas fetch do front-end (adminClient incluso)
│   ├── styles/globals.css        # Reset, fundo, spinner, decoração de Halloween
│   └── types/                    # Tipos de jogador e partida
│
├── shared/tracked-players.json   # Lista de jogadores monitorados
├── supabase/migrations/          # SQL de organização (sync_state, índices, RLS, limpeza)
├── worker/                       # Worker Node alternativo (fora do build do Next)
├── public/images/                # Ícones de tier, medalhas e fallback de Unranked
├── next.config.js
├── vercel.json                   # Cron diário da Vercel
├── tsconfig.json                 # Alias @/* -> ./src/*
└── package.json
```

---

## 4. Como a aplicação funciona

### 4.1 Front-end (uma página, duas "telas")

`pages/index.tsx` alterna entre dois estados via estado React e URL:

1. **Home** — `RankingView`
   - Coluna esquerda: `GrinderCard` com o jogador que tem mais partidas na temporada e estimativa de horas jogadas (28 min por partida).
   - Coluna direita: `RankingTable` com colunas `#`, Invocador, Elo, PDL, V/D e Win Rate.
   - Erros de carregamento/atualização aparecem em um banner com botão **Tentar novamente**.
2. **Detalhe do jogador** — `PlayerDetailView`
   - `PlayerHero` com ícone, tier, divisão e PDL.
   - `MatchHistory` com cards expansíveis (`MatchCard`), que ao abrir mostram a tabela completa dos dois times (`MatchTeamTable`).

O detalhe usa a URL `/?puuid=...` (shallow routing):

- Compartilhar/atualizar a página mantém o jogador aberto.
- O botão "voltar" do navegador volta ao ranking.
- O logo também limpa o parâmetro.

Os dados vêm de dois hooks:

- **`useRanking`**: busca `GET /api/ranking`, calcula o "grinder", expõe `error` e `updateRanking` (POST autenticado em `/api/update-ranking` seguido de recarga).
- **`usePlayerMatches`**: controla a navegação/URL, busca o histórico ao clicar em um jogador, permite atualizar (`POST /api/matches`) e alterna o card expandido. Erros de carregamento inicial ficam visíveis na tela.

### 4.2 Serviços do front-end

| Função | Endpoint | Comportamento |
|---|---|---|
| `fetchRanking()` | `GET /api/ranking` | Lê o ranking do Supabase |
| `triggerRankingUpdate()` | `POST /api/update-ranking` | Força sincronização com a Riot (admin) |
| `fetchPlayerMatches(puuid)` | `GET /api/matches` | Cache-first com TTL |
| `refreshPlayerMatches(puuid)` | `POST /api/matches` | Busca na Riot, salva e devolve o histórico (admin) |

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

### `GET|POST /api/matches?puuid=...&region=americas`
- Rate limit: 30 req/min por IP.
- Valida `puuid` e `region`.
- **GET**: devolve o cache se ele tiver menos de `MATCH_CACHE_TTL_SECONDS` (padrão 300s); caso contrário, sincroniza. Se a Riot falhar e existir cache, devolve o cache marcado como `stale`.
- **POST**: exige admin, força a sincronização com a Riot e devolve `source: "riot"`.
- Detalhes das partidas ausentes são baixados com concorrência limitada (3), reduzindo o tempo total.
- Limite de leitura: **10 partidas** (`MATCHES_LIMIT`).

### `GET /api/player?gameName=...&tagLine=...&region=...&platform=...`
- Rate limit: 20 req/min por IP.
- Valida método, parâmetros, região e plataforma.
- Consulta a Riot em tempo real e devolve um `ProcessedPlayer`.
- Em erro da Riot, devolve snapshot com `status: "ERROR"`; erros inesperados viram 502.

### `GET|POST /api/cron/update-ranking` (cron)
- Mesma lógica de sincronização, via handler compartilhado.
- Quando `CRON_SECRET` existe, exige `Authorization: Bearer <CRON_SECRET>` (a Vercel envia automaticamente).
- Sem `CRON_SECRET`, aceita a chamada com rate limit para não quebrar o cron.

---

## 6. Integração com a Riot

`src/server/riot/client.ts` centraliza o `fetch` com o header `X-Riot-Token` e monta URLs:

- **Regional** (`americas`, `asia`, `europe`, `sea`): Account-V1 e Match-V5.
- **Plataforma** (`br1`, `na1`, ...): Summoner-V4, League-V4 e Spectator-V5.

O cliente agora tem:

- **Timeout** de 10s por requisição (`AbortSignal.timeout`).
- **Retry** para 429, 5xx e falhas de rede (até 3 tentativas).
- **Backoff exponencial** com jitter e respeito ao header `Retry-After`.

Endpoints usados:

| Módulo | Endpoint |
|---|---|
| `account.ts` | `/riot/account/v1/accounts/by-riot-id/{gameName}/{tagLine}` |
| `summoner.ts` | `/lol/summoner/v4/summoners/by-puuid/{puuid}` |
| `league.ts` | `/lol/league/v4/entries/by-puuid/{puuid}` |
| `matches.ts` | `/lol/match/v5/matches/by-puuid/{puuid}/ids?count=10` e `/lol/match/v5/matches/{matchId}` |
| worker | `/lol/spectator/v5/active-games/by-summoner/{puuid}` (partidas ao vivo) |

Delays entre chamadas: **250 ms** entre jogadores e **100 ms** entre partidas. Summoner e League são buscados em paralelo por jogador.

---

## 7. Modelo de dados (Supabase)

O schema real do banco está documentado em `DATABASE.md`. A organização final usa três tabelas:

| Tabela | Papel |
|---|---|
| `players` | Ranking materializado (uma linha por jogador) |
| `player_matches` | Cache das partidas recentes |
| `sync_state` | Horário do ranking + TTL do cache de partidas |

A migration `supabase/migrations/20261202000000_hardening.sql` cria `sync_state`, adiciona `region`/`platform`, normaliza `players`, cria índices/CHECKs/trigger e remove as estruturas legadas `matches` e `ranking_meta`.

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
| `is_online` | boolean | Preenchido pelo worker de live games |
| `current_game_id` | varchar | Id da partida em andamento |
| `game_start_time` | bigint | Timestamp do início |
| `created_at` / `updated_at` | timestamptz | `updated_at` mantido por trigger |

### Tabela `player_matches`

| Coluna | Tipo esperado | Observação |
|---|---|---|
| `puuid` | text | Parte da chave composta |
| `match_id` | text | Parte da chave composta |
| `game_creation` | bigint | Usado para ordenar e podar |
| `data` | jsonb | `MatchSummary` completo |
| `created_at` | timestamptz | Criação da linha |

Chave única composta: `(puuid, match_id)`. Índice de leitura/poda: `(puuid, game_creation desc)`. O app mantém no máximo `MATCH_CACHE_MAX_PER_PLAYER` (padrão 50) partidas por jogador.

### Tabela `sync_state`

| Coluna | Tipo | Observação |
|---|---|---|
| `key` | text, PK | `ranking` ou `matches:<puuid>` |
| `synced_at` | timestamptz | Última sincronização bem-sucedida |

Usada para o TTL do cache de partidas e para o `updatedAt` real do ranking. A migration semeia `ranking` com o maior `players.updated_at` existente. Se a tabela não existir, o app funciona em modo fallback: o cache de partidas sincroniza sempre e o horário do ranking vem de `players.updated_at`.

---

## 8. Estratégia de cache

- O ranking é materializado em `players`; a leitura é sempre no Supabase.
- O histórico usa cache em `player_matches`:
  - `GET` devolve o cache se ele tiver menos de 5 minutos (configurável);
  - se estiver vazio/velho, busca os IDs na Riot, baixa só os detalhes ausentes, salva e poda o excesso;
  - `POST` (botão "Atualizar histórico") força a atualização.
- Detalhes completos de cada partida são armazenados como JSON (`data`).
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
MATCH_CACHE_MAX_PER_PLAYER=50           # limite de partidas por jogador
SYNC_TIME_BUDGET_MS=45000               # orçamento de tempo do sync de ranking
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

# 3. Migration de hardening (recomendada)
#    Rode o SQL de supabase/migrations/20261202000000_hardening.sql no Supabase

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
{ "crons": [{ "path": "/api/cron/update-ranking", "schedule": "0 3 * * *" }] }
```

A Vercel chama `/api/cron/update-ranking` **todos os dias às 03:00 UTC** (00:00 em Brasília). As rotas de sincronização declaram `maxDuration: 120` e o sync respeita um orçamento de tempo configurável para não estourar o limite da função.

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
| 7 | Risco de timeout | `maxDuration: 120`, chamadas em paralelo, concorrência 3 nas partidas e orçamento de 45s |
| 12 | Cache sem TTL | `sync_state` + `MATCH_CACHE_TTL_SECONDS` (fallback: sincroniza sempre) |
| 13 | `player_matches` sem limite | Poda automática mantendo as 50 mais recentes |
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
| 9 | Worker inativo | Cron comentado; `checkLiveGames` não agendado |
| 10 | `is_online` pode ficar preso | Depende do worker de live games |
| 11 | Lógica duplicada Next × worker | Refatoração para pacote compartilhado |
| 22 | Lista de jogadores importada no build | Alterar `tracked-players.json` exige redeploy; solução ideal é tabela no Supabase |
| 28 | Uso extensivo de `any` | Refatorar tipos da Riot e mappers |
| 29 | README incompleto | Atualizado com env vars e migration |
| 30 | DDragon fixo em 14.23.1 | Automatizar versão ou usar CommunityDragon |
| 31 | Next.js 14.1 | Revisar updates de segurança (build atual usa 14.2.35) |
| 32 | `<img>` sem otimização | Avaliar `next/image` ou lazy loading |
| 33 | SEO/OG/favicon | Título/descrição adicionados; faltam favicon e Open Graph |
| 35 | Estilos inline | Migrar para CSS Modules/Tailwind |
| 36 | Histórico fixo em 10 | Sem paginação/"carregar mais" |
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
                                   └──► runRankingSync
```

---

*Documento atualizado após as correções da branch `fix/alta-prioridade-e-melhorias`.*
