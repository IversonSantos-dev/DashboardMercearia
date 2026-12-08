# Diagnóstico de Servidor, Persistência e Deploy — Dashboard Mercearia

**Escopo**: Avaliação técnica da arquitetura atual de build, runtime serverless na **Netlify**, banco **SQLite (`/tmp/dev.db`)**, sincronização **dual-write com Supabase** e **autenticação**, visando a reativação segura em produção.  
*(Documento estritamente diagnóstico — nenhuma alteração foi feita em `prisma/schema.prisma` ou nas rotas de banco neste entregável.)*

---

## 1. Resumo Executivo

A aplicação compila para Next.js 15 (`15.5.29`) com `@netlify/plugin-nextjs` (`^5.16.6`), porém **não está segura para reativação produtiva na configuração atual** devido a quatro classes de risco crítico:

1. **Perda e divergência de dados em Serverless (`/tmp/dev.db`)**: O Prisma usa `provider = "sqlite"` e copia `prisma/dev.db` para `/tmp/dev.db` por instância efêmera. Redeploys, cold starts e escalonamento horizontal descartam ou fragmentam gravações.
2. **Dual-write com Supabase silenciosamente interrompido em Serverless**: Todas as replicações para o Supabase ocorrem em *fire-and-forget* sem `await` (IIFEs ou `.catch()`), sendo congeladas/encerradas pela Netlify Function assim que a resposta HTTP é enviada, além de `supabase-sync.ts` ignorar `{ error }` retornado pelo SDK `@supabase/supabase-js`.
3. **Rotas `/api/*` desprotegidas e cookie estático**: `src/middleware.ts` protege apenas páginas (`/caixa/*`, `/inventario/*`, `/financeiro/*`) e exclui todo `/api/*`; o cookie `admin_session` usa valor estático literal `"authenticated"` com credenciais hardcoded (`Admin` / `Admin123`) em `src/app/api/auth/login/route.ts`.
4. **Higiene de build e traces**: `npm run lint` falhava por ausência de `eslint`/`eslint-config-next` e `.eslintrc.json` (corrigido no Milestone 1), e builds incrementais sobre `.next` antigo podem gerar `ENOENT` em `.nft.json`.

---

## 2. Configuração de Build, Traces e Ambiente Netlify

### Evidências Verificadas no Repositório
- **`netlify.toml`**:
  ```toml
  [build]
    command = "prisma generate && next build"
    publish = ".next"

  [build.environment]
    NODE_VERSION = "20"
  ```
- **`package.json`**:
  - `next`: `^15.2.0` (resolvido para `15.5.29` no lockfile)
  - `@netlify/plugin-nextjs`: `^5.16.6`
  - `@prisma/client` / `prisma`: `^6.4.1` (resolvido para `6.19.3`)
  - `@supabase/supabase-js`: `^2.119.0`
  - `"build": "prisma generate && next build"`, `"lint": "next lint"`
- **`next.config.ts`**:
  - Define `reactStrictMode: true` e `outputFileTracingRoot: path.resolve(__dirname)`.
- **`prisma/schema.prisma`**:
  - `generator client { provider = "prisma-client-js" }` — **não declara `binaryTargets`** (ex.: `["native", "rhel-openssl-3.0.x"]`). Funciona quando `prisma generate` roda diretamente no container Linux de build da Netlify, mas **falha** caso um artefato `.next` pré-compilado no Windows seja publicado.
- **Evidência de trace em `.next/server/app/api/baixa/executar/route.js.nft.json`**:
  - O arquivo de trace gerado localmente lista explicitamente:
    - `../../../../../../prisma/dev.db`
    - `../../../../../../.env` (risco se um `.env` local com segredos existir no ambiente de build sem `.gitignore` / limpeza)
    - `../../../../../../node_modules/.pnpm/@prisma+client.../query_engine-windows.dll.node` (engine do SO de build)
  - Quando a pasta `.next` acumula artefatos mistos entre builds, o passo `Collecting build traces` pode falhar com `ENOENT` em `.next\server\app\api\baixa\executar\route.js.nft.json`; executar limpeza prévia (`.next` limpo) elimina o problema.
- **`.env.example`**:
  - Comentários ainda referenciam `"Vercel & Production"`, sem instruções para Netlify nem variáveis de autenticação (`AUTH_SECRET`, `AUTH_USERNAME`, `AUTH_PASSWORD`).

---

## 3. Riscos de Persistência SQLite (`/tmp/dev.db`) em Serverless

Evidências em **`src/lib/prisma.ts`** (linhas 10–105):

| Achado | Código / Comportamento | Impacto em Produção (Netlify Functions) |
| :--- | :--- | :--- |
| **Banco efêmero por container** | `resolveDatabaseUrl()` detecta `NETLIFY \|\| AWS_LAMBDA_FUNCTION_NAME \|\| VERCEL` e copia `prisma/dev.db` para `/tmp/dev.db` se ainda não existir. | Todo redeploy, reciclagem por ociosidade ou nova instância concorrente volta ao snapshot estático empacotado no deploy. |
| **Split-brain entre instâncias** | Duas requisições simultâneas que escalem para 2 containers Lambda gravam em `/tmp/dev.db` distintos. | Leituras subsequentes (`GET`) retornam dados inconsistentes ou desatualizados ("read-after-write miss"). |
| **Leitura 100% SQLite** | Todas as rotas `GET` (`/api/inventario/produtos`, `/api/financeiro/*`, `/api/despesas`, `/api/baixa/historico`) consultam apenas `prisma.*`, nunca o Supabase. | Mesmo que o dual-write chegue ao Supabase, a UI continua lendo o estado local efêmero de `/tmp/dev.db`. |
| **PRAGMAs sem `await`** | `client.$queryRawUnsafe('PRAGMA journal_mode = WAL;')`, `busy_timeout = 5000`, `synchronous = NORMAL` e `foreign_keys = ON` são disparados sem `await` na inicialização do singleton. | Em *cold start*, a primeira query pode executar antes da aplicação de `busy_timeout` e `foreign_keys = ON`. |
| **Singleton fora de produção** | `if (process.env.NODE_ENV !== "production") { globalThis.prismaGlobal = prisma; }` | Em produção, múltiplas importações/reavaliações de módulo não reutilizam `globalThis.prismaGlobal`, podendo abrir pools/conexões redundantes e repetir PRAGMAs. |
| **Snapshot WAL incompleto** | `fs.copyFileSync(sourcePath, tmpDbPath)` copia apenas `prisma/dev.db`, ignorando `prisma/dev.db-wal` e `prisma/dev.db-shm`. | Qualquer alteração ainda no WAL local antes do deploy não vai para o snapshot se `PRAGMA wal_checkpoint(TRUNCATE);` não for executado antes do commit/build. |

---

## 4. Modos de Falha do Dual-Write com Supabase

Evidências em **`src/lib/supabase.ts`**, **`src/lib/supabase-sync.ts`**, **`src/modules/transacoes/index.ts`** e rotas **`src/app/api/**`**:

1. **Execução *fire-and-forget* encerrada pela função serverless**:
   - `src/modules/transacoes/index.ts` (linhas 300–327): `(async () => { ... })()` após `txResult`, antes de `return txResult;`.
   - `src/app/api/inventario/import/route.ts` (linhas 251–263): `(async () => { ... })()` antes do `NextResponse.json(...)`.
   - `src/app/api/despesas/route.ts` (linhas 182–184 e 245–247): `syncDespesaToSupabase(...).catch(...)` e `deleteDespesaFromSupabase(...).catch(...)` sem `await`.
   - `src/app/api/despesas/[id]/route.ts` (linhas 37–39): `deleteDespesaFromSupabase(id).catch(...)` sem `await`.
   - `src/app/api/financeiro/notas-fiscais/route.ts` (linhas 92–94): `syncNotaFiscalToSupabase(saved).catch(...)` sem `await`.
   - **Impacto**: Em AWS Lambda / Netlify Functions, o runtime congela o event loop imediatamente após retornar a `Response`. Chamadas de rede não aguardadas são abortadas antes de completar o `upsert`/`delete`.
2. **Falhas silenciosas por não inspecionar `{ error }`**:
   - Em `src/lib/supabase-sync.ts`, todas as funções fazem `await supabase.from(...).upsert(...)` / `.delete()` dentro de `try/catch`, **sem verificar `const { error } = await ...`**. O cliente `@supabase/supabase-js` retorna erros de RLS, constraint ou HTTP dentro de `{ error }` sem lançar exceção, fazendo a falha passar despercebida mesmo nos logs.
3. **Fallback perigoso para `ANON_KEY`**:
   - `src/lib/supabase.ts` (linha 4): `process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''`.
   - Se `SUPABASE_SERVICE_ROLE_KEY` não estiver configurada na Netlify, o servidor tenta escrever com a chave pública anônima e é bloqueado caso RLS esteja ativo (sem log, pelo item 2).
   - Se `NEXT_PUBLIC_SUPABASE_URL` ou as chaves estiverem ausentes, `supabase` vira `null` e todas as funções de sync retornam silenciosamente.
4. **Loop sequencial N+1 na importação de inventário**:
   - `src/app/api/inventario/import/route.ts` (linhas 257–259) faz `for (const p of prods) { await syncProdutoEstoqueToSupabase(p); }` um produto por vez. Para planilhas Modelo P7 com ~850+ SKUs, centenas de HTTP round-trips sequenciais excedem facilmente o timeout padrão de Netlify Functions (10s no plano gratuito / 26s em síncronas).
5. **Ausência de migrations/DDL PostgreSQL no repositório**:
   - Não há script SQL/Prisma de criação das tabelas (`produtos_estoque`, `lancamentos_diarios`, `historico_baixas`, `despesas_mensais`, `notas_fiscais_mensais`) para o Supabase versionado no projeto.

---

## 5. Lacunas de Autenticação e Segurança

Evidências em **`src/middleware.ts`** e **`src/app/api/auth/login/route.ts`**:

| Lacuna | Evidência no Código | Risco |
| :--- | :--- | :--- |
| **`/api/*` totalmente exposto** | `middleware.ts` linha 23: `matcher: ["/caixa/:path*", "/inventario/:path*", "/financeiro/:path*"]`. | Qualquer cliente externo pode chamar `POST /api/baixa/executar`, `POST /api/inventario/import`, `POST/DELETE /api/despesas`, `POST /api/financeiro/notas-fiscais` e ler todos os `GET` sem sessão. |
| **Cookie estático falsificável** | `login/route.ts` linha 12 & `middleware.ts` linha 12: compara `session.value !== "authenticated"`. | Basta enviar o header `Cookie: admin_session=authenticated` para contornar o middleware em todas as rotas de UI. |
| **Credenciais hardcoded** | `login/route.ts` linha 9: `if (username === "Admin" && password === "Admin123")`. | Credenciais triviais expostas no código-fonte sem rotação via variáveis de ambiente. |
| **Flag `secure` em HTTP local** | `login/route.ts` linha 15: `secure: process.env.NODE_ENV === "production"`. | Funciona normalmente na Netlify (HTTPS), mas impede login em `next start` acessado via HTTP em IP da rede local da loja (exceto `localhost`). |

---

## 6. Matriz de Variáveis de Ambiente (Netlify)

Configure em **Netlify > Site configuration > Environment variables**:

| Variável | Obrigatória | Escopo | Finalidade / Observação |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Sim | Build & Runtime | URL do projeto Supabase (`https://<ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sim (se usada no client/fallback) | Build & Runtime | Chave pública anônima do Supabase. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Sim (Crítica)** | **Runtime apenas (Server)** | Chave de serviço para bypass de RLS nas escritas do servidor. **Nunca** expor com `NEXT_PUBLIC_`. |
| `DATABASE_URL` | Sim no Caminho 1 / Opcional no Caminho 2 | Build & Runtime | Caminho 1: string `postgresql://...` (Pooler Supabase / PgBouncer com `?pgbouncer=true&connection_limit=1`). Caminho 2: omitir ou `"file:./dev.db"` (vira `/tmp/dev.db`). |
| `DIRECT_URL` | Sim no Caminho 1 | Build / Migrations | Conexão direta PostgreSQL (porta `5432`) para `prisma migrate deploy` / `db push` fora do PgBouncer. |
| `AUTH_USERNAME` | Recomendada | Runtime | Usuário administrativo (substituir `"Admin"` hardcoded). |
| `AUTH_PASSWORD` / `AUTH_PASSWORD_HASH` | Recomendada | Runtime | Senha ou hash seguro do administrador (substituir `"Admin123"`). |
| `AUTH_SECRET` | Recomendada | Runtime | Segredo aleatório (>= 32 bytes) para assinatura HMAC-SHA256 do cookie `admin_session` no `middleware.ts` (compatível com Web Crypto / Edge). |

---

## 7. Roteiro Prático de Reativação Segura na Netlify

### Caminho 1 — Recomendado para Produção Real (Persistência Única em Supabase PostgreSQL)

1. **Migrar o datasource do Prisma para PostgreSQL**:
   - Atualizar `prisma/schema.prisma` para `provider = "postgresql"`, adicionando `directUrl = env("DIRECT_URL")` e `binaryTargets = ["native", "rhel-openssl-3.0.x"]`.
   - Gerar/aplicar schema no Supabase com `npx prisma db push` (ou migrations PostgreSQL) usando `DIRECT_URL`.
   - Importar/migrar os dados atuais de `prisma/dev.db` para as tabelas do Supabase antes de ativar o tráfego.
   - Remover a cópia para `/tmp/dev.db` e o dual-write assíncrono redundante (Prisma passa a ler e gravar diretamente na fonte única online).
2. **Fechar lacunas de autenticação**:
   - Mover credenciais para `AUTH_USERNAME` / `AUTH_PASSWORD` (ou hash) e assinar `admin_session` com HMAC-SHA256 usando `AUTH_SECRET`.
   - Estender `src/middleware.ts` para proteger `/api/baixa/:path*`, `/api/inventario/:path*`, `/api/despesas/:path*` e `/api/financeiro/:path*` (retornando HTTP `401` JSON em chamadas `/api/*` sem sessão válida, mantendo `/api/auth/login` público).
3. **Configurar Netlify e validar**:
   - Cadastrar `DATABASE_URL` (pooler), `DIRECT_URL`, `AUTH_SECRET`, `AUTH_USERNAME`, `AUTH_PASSWORD` e chaves Supabase no painel da Netlify.
   - Garantir build limpo (`prisma generate && next build`) com `NODE_VERSION = "20"`.
   - Executar smoke test pós-deploy: `GET /login` -> login -> `/inventario` -> `/caixa` -> `POST /api/baixa/executar` -> recarregar `/financeiro` e confirmar persistência entre invocações.

### Caminho 2 — Reativação Interina na Netlify (Demo / Portfólio mantendo SQLite + Dual-Write)

> **Aviso**: Mesmo com os ajustes abaixo, leituras (`GET`) em containers diferentes enxergarão apenas o snapshot de `prisma/dev.db` empacotado + escritas ocorridas naquele mesmo container `/tmp/dev.db`. Use este caminho apenas enquanto a operação oficial rodar localmente e a Netlify servir como espelho/demonstração.

1. **Preparar snapshot SQLite íntegro antes do deploy**:
   - Consolidar o WAL no banco versionado executando no SQLite local:
     ```sql
     PRAGMA wal_checkpoint(TRUNCATE);
     ```
   - Verificar que `prisma/dev.db` está atualizado e não há `.env` com segredos incluído no deploy.
2. **Corrigir o dual-write para sobreviver ao lifecycle Serverless**:
   - Substituir IIFEs fire-and-forget por `await` (ou `after()` do `next/server` quando suportado pelo adaptador Netlify) em `src/modules/transacoes/index.ts` e rotas `api/despesas`, `api/financeiro/notas-fiscais` e `api/inventario/import`.
   - Em `src/lib/supabase-sync.ts`, checar `const { error } = await supabase.from(...).upsert(...)` e logar/tratar erros explicitamente.
   - Trocar o loop sequencial em `src/app/api/inventario/import/route.ts` por `upsert` em lote (chunks de 50–100 itens por chamada ao Supabase) para evitar timeout.
3. **Endurecer autenticação e cache do Prisma**:
   - Proteger rotas `/api/*` privadas no `middleware.ts`, substituir cookie estático por token assinado com `AUTH_SECRET` e remover credenciais hardcoded.
   - Garantir `globalThis.prismaGlobal` também em produção em `src/lib/prisma.ts` e aguardar PRAGMAs apenas uma vez na inicialização da conexão.
4. **Checklist de validação na Netlify**:
   - Configurar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` e variáveis `AUTH_*` na Netlify.
   - Confirmar que as 5 tabelas existem no Supabase e que não há erros `[Supabase Sync]` nos Function Logs da Netlify após uma baixa de teste e criação de despesa.
