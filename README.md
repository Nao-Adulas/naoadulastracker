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
   MATCH_CACHE_MAX_PER_PLAYER=50
   SYNC_TIME_BUDGET_MS=45000

   # Região/plataforma padrão (padrão: americas / br1)
   NEXT_PUBLIC_DEFAULT_REGION=americas
   NEXT_PUBLIC_DEFAULT_PLATFORM=br1
   ```

3. Rode a migration de hardening no SQL Editor do Supabase:

   ```
   supabase/migrations/20261202000000_hardening.sql
   ```

   Ela cria a tabela `sync_state` (horário dedicado da última sincronização do
   ranking e TTL do cache de partidas), adiciona `region`/`platform` em
   `players`, normaliza colunas, cria índices/CHECKs/trigger, habilita RLS e
   remove as estruturas legadas `matches` e `ranking_meta`. Sem a migration o
   app continua funcionando: o cache de partidas sincroniza sempre e o horário
   do ranking usa `players.updated_at` como fallback.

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
| `/api/update-ranking` | POST | admin | Sincroniza o ranking |
| `/api/cron/update-ranking` | GET/POST | cron secret | Usada pelo cron da Vercel |
| `/api/player?gameName=...&tagLine=...` | GET | rate limit | Perfil em tempo real na Riot |

Quando `ADMIN_API_SECRET` está configurado, chame as rotas administrativas com:

```bash
curl -X POST https://seu-app.vercel.app/api/update-ranking \
  -H "Authorization: Bearer $ADMIN_API_SECRET"
```

Sem `ADMIN_API_SECRET`, as rotas administrativas aceitam apenas requisições
same-origin (a interface continua funcionando) e aplicam rate limit.

## Deep link de jogador

O detalhe de um jogador fica em `/?puuid=...`, permitindo compartilhar o link,
atualizar a página e usar o botão voltar do navegador.

## Worker

A pasta `worker/` contém uma alternativa Node para sincronização diária e
detecção de partidas ao vivo. Ela está fora do build do Next e não é necessária
para o deploy na Vercel.
