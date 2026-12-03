-- Organização do schema com as necessidades atuais da aplicação (NaoAdulas.gg)
--
-- Pode ser executado no SQL Editor do Supabase ou via `supabase db push`.
-- É idempotente: pode rodar mais de uma vez sem recriar o que já existe.
--
-- Resumo:
--   1. Cria `sync_state` (horário do ranking + TTL do cache de partidas) e
--      semeia a chave `ranking` com o maior `players.updated_at` atual.
--   2. Adiciona `region` e `platform` em `players`.
--   3. Normaliza colunas e aplica NOT NULL/CHECK onde o app sempre grava valor.
--   4. Garante a unicidade de `players.puuid` usada pelos upserts.
--   5. Cria índices de leitura/poda e trigger de `updated_at`.
--   6. Remove estruturas vazias/sem uso: tabelas `matches` e `ranking_meta`
--      e colunas `players.last_match_id` / `players.matches_synced_at`.
--   7. Habilita RLS (o backend usa a service role key).
--
-- Atenção: o passo 6 remove objetos que hoje estão vazios. Se quiser preservá-los,
-- comente as linhas indicadas antes de executar.

begin;

-- 1. Estado de sincronização -------------------------------------------------

create table if not exists public.sync_state (
  key text primary key,
  synced_at timestamptz not null default now()
);

alter table public.sync_state
  alter column synced_at set default now();

-- Semeia o horário do ranking com o que já existe no banco. Assim o primeiro
-- acesso após a migration não mostra "Ainda não sincronizado" sem motivo.
insert into public.sync_state (key, synced_at)
select 'ranking', max(updated_at)
from public.players
having max(updated_at) is not null
on conflict (key) do nothing;

-- 2. Região e plataforma ------------------------------------------------------
-- O worker de partidas ao vivo lê `players.platform`; o registro explícito
-- também permite acompanhar jogadores de outras regiões no futuro.

alter table public.players
  add column if not exists region varchar(20) not null default 'americas',
  add column if not exists platform varchar(20) not null default 'br1';

update public.players set region = 'americas' where region is null;
update public.players set platform = 'br1' where platform is null;

-- 3. Normalização, NOT NULL e CHECK ------------------------------------------
-- `win_rate` continua NOT NULL com padrão 0 para bater com o que o app grava.
-- A interface já exibe "—" quando o jogador não tem partidas.

update public.players set profile_icon_id = 0 where profile_icon_id is null;
update public.players set tier = 'UNRANKED' where tier is null;
update public.players set rank = '' where rank is null;
update public.players set league_points = 0 where league_points is null;
update public.players set wins = 0 where wins is null;
update public.players set losses = 0 where losses is null;
update public.players set win_rate = 0 where win_rate is null;
update public.players set is_online = false where is_online is null;

update public.players
set win_rate = 0
where win_rate < 0 or win_rate > 100;

alter table public.players
  alter column profile_icon_id set default 0,
  alter column profile_icon_id set not null,
  alter column tier set default 'UNRANKED',
  alter column tier set not null,
  alter column rank set default '',
  alter column rank set not null,
  alter column league_points set default 0,
  alter column league_points set not null,
  alter column wins set default 0,
  alter column wins set not null,
  alter column losses set default 0,
  alter column losses set not null,
  alter column win_rate set default 0,
  alter column win_rate set not null,
  alter column is_online set default false,
  alter column is_online set not null;

alter table public.players
  drop constraint if exists players_win_rate_check,
  drop constraint if exists players_wins_check,
  drop constraint if exists players_losses_check,
  drop constraint if exists players_league_points_check;

alter table public.players
  add constraint players_win_rate_check
    check (win_rate >= 0 and win_rate <= 100),
  add constraint players_wins_check
    check (wins >= 0),
  add constraint players_losses_check
    check (losses >= 0),
  add constraint players_league_points_check
    check (league_points >= 0);

-- 4. Unicidade de puuid ------------------------------------------------------

do $$
begin
  if exists (
    select 1
    from public.players
    group by puuid
    having count(*) > 1
  ) then
    raise exception 'players.puuid possui duplicatas; corrija antes de criar o índice único';
  end if;
end;
$$;

create unique index if not exists players_puuid_unique_idx
  on public.players (puuid);

-- 5. Índices e updated_at ----------------------------------------------------

create index if not exists player_matches_puuid_game_creation_idx
  on public.player_matches (puuid, game_creation desc, match_id desc);

create index if not exists players_updated_at_idx
  on public.players (updated_at desc);

-- Mantém `updated_at` coerente com a última gravação da linha. O horário
-- exibido no ranking usa `sync_state`; este campo é apenas a data da linha.
create or replace function public.players_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists players_set_updated_at on public.players;

create trigger players_set_updated_at
before update on public.players
for each row execute function public.players_set_updated_at();

-- 6. Limpeza de estruturas sem uso -------------------------------------------
-- As tabelas abaixo estavam vazias e não são referenciadas pelo código atual.

alter table public.players drop column if exists last_match_id;
alter table public.players drop column if exists matches_synced_at;

drop table if exists public.matches;
drop table if exists public.ranking_meta;

-- 7. RLS ---------------------------------------------------------------------

alter table public.players enable row level security;
alter table public.player_matches enable row level security;
alter table public.sync_state enable row level security;

-- 8. Documentação no catálogo ------------------------------------------------

comment on table public.players is
  'Ranking materializado: uma linha por jogador monitorado.';
comment on column public.players.puuid is
  'PUUID da Riot; chave única usada nos upserts.';
comment on column public.players.region is
  'Região Riot: americas, asia, europe ou sea.';
comment on column public.players.platform is
  'Plataforma Riot: br1, na1, euw1, kr, etc.';
comment on column public.players.updated_at is
  'Última gravação da linha. O horário do ranking fica em sync_state.';

comment on table public.player_matches is
  'Cache das partidas recentes por jogador.';
comment on table public.sync_state is
  'Última sincronização por chave: ranking ou matches:<puuid>.';

commit;
