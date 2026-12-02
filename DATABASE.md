# Banco de dados — NaoAdulas.gg

Documento gerado em **02/12/2026** a partir do schema público exposto pelo Supabase (PostgREST/OpenAPI) e de contagens reais feitas no banco.

> Este arquivo descreve **tabelas e colunas**. Ele não é um dump SQL completo: não inclui todos os índices, constraints, triggers, funções, policies de RLS nem permissões. Para o DDL completo, veja a seção [Como gerar um dump completo](#como-gerar-um-dump-completo).

## Resumo

| Tabela | Registros | Situação atual | Depois da migration |
|---|---:|---|---|
| `players` | 9 | Ranking materializado | Mantida e normalizada |
| `player_matches` | 151 | Cache do histórico | Mantida |
| `matches` | 0 | Legada, sem uso | **Removida** |
| `ranking_meta` | 0 | Legada, sem uso | **Removida** |
| `sync_state` | — | **Não existe ainda** | Criada e semeada |

A migration responsável pela organização é:

```text
supabase/migrations/20261202000000_hardening.sql
```

Ela é idempotente e pode ser executada no **SQL Editor** do Supabase.

---

## Estado atual (antes da migration)

### `players`

Uma linha por jogador monitorado. É a fonte do ranking exibido na home.

| Coluna | Tipo | Obrigatória | Padrão | Observação |
|---|---|---|:---:|---|
| `id` | `uuid` | sim | `gen_random_uuid()` | PK |
| `game_name` | `varchar(100)` | sim | — | Nome do invocador |
| `tag_line` | `varchar(20)` | sim | — | Tag do Riot ID |
| `riot_id` | `varchar(120)` | sim | — | `game_name#tag_line` |
| `puuid` | `varchar(255)` | sim | — | Chave usada nos upserts (`onConflict: puuid`) |
| `summoner_id` | `varchar(255)` | não | — | Legado da Summoner-V4 |
| `profile_icon_id` | `int4` | não | `0` | Ícone de perfil |
| `tier` | `varchar(50)` | não | `'UNRANKED'` | `CHALLENGER` ... `IRON`, `UNRANKED` |
| `rank` | `varchar(10)` | não | `''` | Divisão `I`–`IV` |
| `league_points` | `int4` | não | `0` | PDL |
| `wins` | `int4` | não | `0` | Vitórias na Solo/Duo |
| `losses` | `int4` | não | `0` | Derrotas na Solo/Duo |
| `win_rate` | `numeric` | não | `0` | Percentual calculado |
| `is_online` | `bool` | não | `false` | Preenchido pelo worker de live games |
| `current_game_id` | `varchar(100)` | não | — | Partida em andamento |
| `game_start_time` | `int8` | não | — | Início da partida em andamento |
| `created_at` | `timestamptz` | sim | `timezone('utc', now())` | Criação da linha |
| `updated_at` | `timestamptz` | sim | `timezone('utc', now())` | Última gravação da linha |
| `last_match_id` | `text` | não | — | Sem uso no código atual |
| `matches_synced_at` | `timestamptz` | não | — | Sem uso no código atual |

**Problemas atuais:**

- `puuid` não tem unique index explícito, mas é usado como `onConflict` no upsert.
- `region` e `platform` não existem na tabela; o worker usa `br1` como fallback.
- Várias colunas que o app sempre grava continuam aceitando `NULL`.
- `last_match_id` e `matches_synced_at` estão sem uso.
- `updated_at` não tem trigger; pode não refletir a última gravação.
- `win_rate` não tem CHECK de faixa.

### `player_matches`

Cache das partidas por jogador. O código usa esta tabela, não a `matches`.

| Coluna | Tipo | Obrigatória | Padrão | Observação |
|---|---|---|:---:|---|
| `puuid` | `text` | sim | — | Parte da PK composta |
| `match_id` | `text` | sim | — | Parte da PK composta |
| `game_creation` | `int8` | sim | — | Usado para ordenar e podar |
| `data` | `jsonb` | sim | — | `MatchSummary` completo |
| `created_at` | `timestamptz` | sim | `now()` | Criação da linha |

- PK composta: `(puuid, match_id)`.
- O código mantém no máximo `MATCH_CACHE_MAX_PER_PLAYER` (padrão **50**) partidas por jogador.
- A migration adiciona o índice `(puuid, game_creation desc)` usado na leitura e na poda.

### `matches` (legada)

Tabela existente, atualmente com **0 registros** e sem referências no código. Modelo antigo de cache de partidas.

| Coluna | Tipo | Obrigatória | Padrão |
|---|---|---|:---:|
| `match_id` | `varchar(100)` | sim | — |
| `game_mode` | `varchar(50)` | não | — |
| `game_duration` | `int4` | não | — |
| `game_creation` | `int8` | não | — |
| `raw_data` | `jsonb` | sim | — |
| `created_at` | `timestamptz` | sim | `timezone('utc', now())` |

A migration remove esta tabela. Se quiser preservá-la, comente o `drop table` correspondente.

### `ranking_meta` (legada)

Tabela singleton, atualmente com **0 registros** e sem uso no código. Tem `manual_updated_at`, que foi substituído por `sync_state`.

| Coluna | Tipo | Obrigatória | Padrão |
|---|---|---|:---:|
| `id` | `smallint` | sim | `1` |
| `manual_updated_at` | `timestamptz` | sim | `now()` |

A migration remove esta tabela. Se quiser preservá-la, comente o `drop table` correspondente.

---

## Estado alvo (depois da migration)

### `players`

| Coluna | Tipo | Obrigatória | Padrão | Observação |
|---|---|---|:---:|---|
| `id` | `uuid` | sim | `gen_random_uuid()` | PK |
| `game_name` | `varchar(100)` | sim | — | |
| `tag_line` | `varchar(20)` | sim | — | |
| `riot_id` | `varchar(120)` | sim | — | |
| `puuid` | `varchar(255)` | sim | — | **Unique index** |
| `region` | `varchar(20)` | sim | `'americas'` | Nova coluna |
| `platform` | `varchar(20)` | sim | `'br1'` | Nova coluna |
| `summoner_id` | `varchar(255)` | não | — | |
| `profile_icon_id` | `int4` | sim | `0` | |
| `tier` | `varchar(50)` | sim | `'UNRANKED'` | |
| `rank` | `varchar(10)` | sim | `''` | |
| `league_points` | `int4` | sim | `0` | CHECK `>= 0` |
| `wins` | `int4` | sim | `0` | CHECK `>= 0` |
| `losses` | `int4` | sim | `0` | CHECK `>= 0` |
| `win_rate` | `numeric` | sim | `0` | CHECK entre `0` e `100` |
| `is_online` | `bool` | sim | `false` | |
| `current_game_id` | `varchar(100)` | não | — | |
| `game_start_time` | `int8` | não | — | |
| `created_at` | `timestamptz` | sim | `now()` | |
| `updated_at` | `timestamptz` | sim | `now()` | Atualizado por trigger |

- Índice único: `players_puuid_unique_idx (puuid)`.
- Índice de leitura: `players_updated_at_idx (updated_at desc)`.
- Trigger `players_set_updated_at` mantém `updated_at` igual ao momento da última gravação.
- Colunas removidas: `last_match_id` e `matches_synced_at`.

### `player_matches`

Sem mudança de colunas. A migration adiciona:

```sql
create index if not exists player_matches_puuid_game_creation_idx
  on public.player_matches (puuid, game_creation desc);
```

### `sync_state` (nova)

| Coluna | Tipo | Observação |
|---|---|---|
| `key` | `text` PK | `ranking` ou `matches:<puuid>` |
| `synced_at` | `timestamptz` | Última sincronização bem-sucedida |

- Usada para o **horário real do ranking** (`key = 'ranking'`) e para o **TTL do cache de partidas** (`matches:<puuid>`).
- A migration semeia `ranking` com o maior `players.updated_at` existente.
- O horário só muda quando uma sincronização grava pelo menos um jogador (`synced > 0`), seja pelo botão ou pelo cron.

### RLS

A migration habilita RLS em `players`, `player_matches` e `sync_state`.

O app acessa o banco somente no servidor, com a **service role key**, que ignora RLS. Não há policies públicas; isso impede acesso direto com a chave anônima.

---

## Como aplicar

### SQL Editor (mais simples)

1. Abra o **SQL Editor** no painel do Supabase.
2. Cole o conteúdo de `supabase/migrations/20261202000000_hardening.sql`.
3. Execute.

### Supabase CLI

```bash
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

> A migration usa `begin`/`commit`. Se algo falhar, nada é aplicado.

### Verificação pós-migration

Rode no SQL Editor para confirmar o resultado:

```sql
-- Tabelas que devem existir
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;

-- Colunas novas e NOT NULL
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'players'
  and column_name in ('region', 'platform', 'win_rate', 'updated_at')
order by column_name;

-- Índice único de puuid
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'players'
  and indexname = 'players_puuid_unique_idx';

-- Trigger de updated_at
select tgname
from pg_trigger
where tgrelid = 'public.players'::regclass
  and tgname = 'players_set_updated_at';

-- Horário semeado do ranking
select key, synced_at
from public.sync_state
where key = 'ranking';
```

O resultado esperado é:

- `players`, `player_matches` e `sync_state` presentes.
- `matches` e `ranking_meta` ausentes.
- `region` e `platform` presentes e `NOT NULL`.
- `players_puuid_unique_idx` e `players_set_updated_at` presentes.
- Uma linha `ranking` em `sync_state`.

---

## Como gerar um dump completo

### Opção 1 — `pg_dump` (recomendada)

1. No painel do Supabase, vá em **Project Settings → Database → Connection string** e copie a URI (use a conexão **Session pooler** ou **Direct**).
2. Guarde a URI em uma variável de ambiente, sem colar em arquivos versionados:

   ```powershell
   $env:SUPABASE_DB_URL = "postgresql://postgres.xxxx:SUA_SENHA@aws-0-regiao.pooler.supabase.com:5432/postgres"
   ```

3. Gere apenas o schema (DDL):

   ```powershell
   pg_dump $env:SUPABASE_DB_URL `
     --schema=public `
     --schema-only `
     --no-owner `
     --no-privileges `
     --file=database-schema.sql
   ```

4. Se quiser schema + dados:

   ```powershell
   pg_dump $env:SUPABASE_DB_URL `
     --schema=public `
     --no-owner `
     --no-privileges `
     --file=database-full.sql
   ```

   Para um arquivo que possa recriar os objetos, adicione `--clean --if-exists`.

> No Windows, se `pg_dump` não estiver instalado, instale o cliente do PostgreSQL (por exemplo, `winget install PostgreSQL.PostgreSQL`) ou use a opção 2.

### Opção 2 — Supabase CLI

O comando `supabase db dump` executa o `pg_dump` em um container, então precisa do **Docker** rodando.

```bash
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db dump --remote -f database-schema.sql --schema public
```

Para incluir os dados:

```bash
npx supabase db dump --remote -f database-full.sql --schema public --data-only
```

### Opção 3 — SQL Editor (visão rápida)

No **SQL Editor** do Supabase, rode e exporte o resultado como CSV:

```sql
select
  table_name,
  column_name,
  data_type,
  udt_name,
  is_nullable,
  column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;
```

Para índices:

```sql
select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public'
order by tablename, indexname;
```

Para constraints:

```sql
select
  conrelid::regclass as tabela,
  conname as constraint_name,
  pg_get_constraintdef(oid) as definicao
from pg_constraint
where connamespace = 'public'::regnamespace
order by 1, 2;
```

> Evite colocar a URI do banco, senha ou service role key em arquivos que possam ser commitados. Use variáveis de ambiente ou o gerenciador de segredos da Vercel/Supabase.
