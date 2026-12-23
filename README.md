# Paggo

**Seu dinheiro, simples de ver e fácil de planejar.**

**App no ar:** https://paggo-roan.vercel.app · **API:** https://paggo-api-15j6.onrender.com

App de finanças pessoais criado para o hackathon (Trilha 05 · Pagamentos & Finanças): dashboard claro, limites por categoria, boletos e assinaturas, cofrinhos com aporte real, plano do mês, assistente com IA e lembretes de boletos por e-mail/WhatsApp — tudo em linguagem simples e acessível.

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend (`/`) | React 19 + TypeScript + Vite, Tailwind 4, Recharts, CSS Modules |
| Backend (`server/`) | Node + Express 5 + TypeScript, Prisma 6, PostgreSQL, JWT |
| IA | Google Gemini via REST (com fallback local determinístico) |
| Banco | PostgreSQL via `docker-compose.yml` |

## Como rodar

### 1. Banco de dados

```bash
docker compose up -d
```

Sobe o Postgres `paggo` em `localhost:5432` (container `paggo-postgres`).

### 2. Backend

```bash
cp server/.env.example server/.env   # ajuste se necessário
cd server
npm install
npx prisma migrate dev               # cria as tabelas
npm run dev                          # API em http://localhost:3001
```

Testes (usam repositórios InMemory — não precisam de banco):

```bash
cd server && npm test
```

### 3. Frontend

```bash
cp .env.example .env                 # ajuste se necessário
npm install
npm run dev                          # app em http://localhost:5173
```

O Vite faz proxy de `/api` para `http://localhost:3001`, então o front funciona
com o backend local sem configurar nada. Sem backend, o app cai no fallback
local (localStorage) — útil para demo offline.

## Configuração (.env)

### Raiz — `.env` (copie de `.env.example`)

| Variável | Uso |
|---|---|
| `VITE_API_URL` | URL da API (padrão `http://localhost:3001/api`) |
| `VITE_GOOGLE_CLIENT_ID` | Client ID do Google OAuth (vazio = mock local) |
| `VITE_ENABLE_GOOGLE_MOCK` | Habilita o mock de login Google |

### `server/.env` (copie de `server/.env.example`)

| Variável | Uso |
|---|---|
| `PORT` | Porta da API (3001) |
| `DATABASE_URL` | Conexão do Postgres |
| `JWT_SECRET` | Segredo dos tokens de sessão |
| `LGPD_ENCRYPTION_KEY` | Chave AES-256-GCM dos dados sensíveis |
| `LGPD_HASH_SECRET` | Segredo do índice cego de CPF |
| `GOOGLE_CLIENT_ID` / `ALLOW_GOOGLE_MOCK` | OAuth real / mock |
| `CORS_ORIGIN` | Origens permitidas (separadas por vírgula) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | IA real; sem chave, responde com fallback local |
| `APP_URL` | URL pública do app — base dos links enviados por e-mail (obrigatória em produção) |
| `SMTP_URL` / `MAIL_FROM` | Envio de e-mails: verificação, reset de senha e lembretes de boletos (`SMTP_URL` obrigatória em produção) |
| `NVOIP_CLIENT_ID` / `NVOIP_CLIENT_SECRET` / `NVOIP_INSTANCE` / `NVOIP_TEMPLATE_*_ID` | Lembretes de boletos por WhatsApp — opcional; sem credenciais, os lembretes vão só por e-mail |
| `ENABLE_DEMO` / `DEMO_PASSWORD` | Conta de demonstração somente leitura (desligada por padrão) |
| `FIRECRAWL_API_KEY` | Cotações reais de mercado — opcional, há fallback local |

> Os valores dos exemplos são apenas para desenvolvimento — troque tudo em produção.

## CI

`.github/workflows/ci.yml` roda em push/PR: lint + typecheck + build do front e
testes + build do backend (Node LTS, cache de npm, sem banco — os testes usam stores InMemory).

## Deploy

- `render.yaml`: blueprint do backend + Postgres gerenciado no Render.
- `vercel.json`: build do front na Vercel (o rewrite `/api` já aponta para a API no Render).

### Variáveis de produção

**Vercel** (front, em *Project Settings → Environment Variables*):

| Variável | Valor |
|---|---|
| `VITE_GOOGLE_CLIENT_ID` | Client ID do Google Cloud (OAuth · tipo "Aplicativo da Web") |

**Render** (API, as `sync: false` do `render.yaml`):

| Variável | Valor |
|---|---|
| `APP_URL` | `https://paggo-roan.vercel.app` (links enviados por e-mail) |
| `CORS_ORIGIN` | `https://paggo-roan.vercel.app` |
| `GOOGLE_CLIENT_ID` | O mesmo Client ID do front |
| `SMTP_URL` | `smtps://usuario:senha@servidor` — obrigatória para verificação de e-mail e reset de senha |
| `MAIL_FROM` | Remetente, ex.: `Paggo <noreply@seudominio.com>` |
| `NVOIP_*` | Opcional — lembretes de boletos por WhatsApp (sem elas, só e-mail) |

**Google Cloud Console**: no Client ID, cadastrar `https://paggo-roan.vercel.app`
em *Origens JavaScript autorizadas* (e `http://localhost:5173` para dev).

## Estrutura

```
src/          Frontend React (páginas, componentes, contexts, services)
server/       API Express (rotas, repositórios Prisma/InMemory, utils LGPD/IA)
server/tests/ Testes node:test por bloco do roadmap
ROADMAP.md    Plano de execução do hackathon
```
