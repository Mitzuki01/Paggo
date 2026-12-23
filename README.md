# 💜 Paggo

**Seu dinheiro, simples de ver e fácil de planejar.**


App web de finanças pessoais feito para o Hackathon, **Trilha 05 · Pagamentos & Finanças**.
O Paggo mostra para onde vai o dinheiro do mês (assinaturas esquecidas, boletos atrasados,
gastos por impulso) com gráficos, cartões e cofrinhos, em linguagem simples e com
acessibilidade forte, pensado também para pessoas mais velhas.

> 🔗 **App no ar:** https://paggo-roan.vercel.app · **API:** https://paggo-api-15j6.onrender.com
> 🧪 **Conta de demonstração:** Júlia Mendes (Premium). A senha fica com a equipe.

---

## ✨ O que o app faz

| Tela | O que tem |
|---|---|
| **Boas-vindas, login e cadastro** | Login com Google ou e-mail e senha, "esqueci a senha" (link vale 20 min), cadastro em 2 passos (conta → sobre você), só maiores de 18 anos |
| **Primeiros passos (onboarding)** | 7 passos: boas-vindas, acessibilidade, renda (único obrigatório), contas fixas e assinaturas, limites, primeira meta e plano da IA |
| **Início** | Resumo do mês, gráfico do saldo (3 ou 12 meses), limites, cofrinhos e boletos |
| **Transações** | Lançamentos por dia com filtros e rosca por categoria · Limites do mês (Tranquilo / Atenção / Estourou) · Boletos e assinaturas com calendário, "Já paguei" e sino de avisos |
| **Metas** | Cofrinhos com "Guardar dinheiro" e "Tirar dinheiro" |
| **Insights** | Quanto sobrou no mês (6 meses), comparação com o mês anterior **em reais**, onde mais gastou, alertas e dicas |
| **Perfil** | Renda, WhatsApp para lembretes, trocar senha, excluir conta |
| **IA** | Plano do mês e chat com o Paggo (Google Gemini, com respostas locais de reserva quando não há chave) |
| **Lembretes por e-mail e WhatsApp** | Aviso diário de boletos e lembrete de meta — WhatsApp via Nvoip (opcional) ou e-mail para quem não cadastrou número |
| **Termos e Privacidade** | Textos "sem juridiquês", abrem por cima da tela (`#termos` / `#privacidade`) |

**Acessibilidade (grátis para todos):** modo escuro, paletas para daltônicos, letra maior ou menor (A- / A+) e tipo de letra (Aa).

### Planos

| | Grátis | Premium (R$ 23,90/mês) |
|---|---|---|
| Limites de gasto | 3 categorias | Sem teto |
| Assinaturas | 3 | Sem teto |
| Metas em andamento | 3 | Sem teto |
| Gráfico do saldo | 3 meses | 12 meses |
| IA | 1 plano por mês | Chat com 10 perguntas por mês |

As regras valem nas telas **e** no servidor (`backend/src/utils/planLimits.ts`).
O pagamento do Premium ainda não existe: hoje só a conta de demonstração é Premium.

---

## 🧰 Tecnologias

| Parte | Tecnologia |
|---|---|
| Front (`frontend/`) | React 19, TypeScript, Vite 8, CSS Modules, Tailwind 4, Recharts, Motion, fontes Manrope e Lexend (servidas pelo próprio app, sem Google Fonts) |
| API (`backend/`) | Node, Express 5, TypeScript, Prisma 6, Zod, JWT, Helmet |
| Banco | PostgreSQL 16 (Docker) |
| IA | Google Gemini via REST |
| Extras | Nodemailer (e-mails), Nvoip (WhatsApp), Firecrawl (cotações, opcional) |
| Segurança e LGPD | CPF e telefone criptografados (AES-256-GCM) + índice cego do CPF (HMAC-SHA256); a IA nunca recebe dados pessoais |

---

## 🚀 Como rodar no computador

Precisa de **Node LTS** e **Docker**.

### 1. Banco de dados

```bash
docker compose up -d
```

Sobe o Postgres `paggo` em `localhost:5432` (container `paggo-postgres`).

### 2. API

```bash
cp backend/.env.example backend/.env
cd backend
npm install
npx prisma migrate dev      # cria as tabelas
npm run dev                 # API em http://localhost:3001
```

Sem o banco ligado, a API sobe mesmo assim, guardando tudo **em memória** (os dados somem ao reiniciar).

### 3. App

```bash
cp frontend/.env.example frontend/.env
cd frontend
npm install
npm run dev                 # app em http://localhost:5173
```

O Vite repassa `/api` para `http://localhost:3001`, então o app conversa com a API local sem configurar nada.

---

## ⚙️ Variáveis de ambiente

### App — `frontend/.env` (copie de `frontend/.env.example`)

| Variável | Para que serve |
|---|---|
| `VITE_API_URL` | Endereço da API (padrão `http://localhost:3001/api`) |
| `VITE_GOOGLE_CLIENT_ID` | Client ID do login com Google |
| `VITE_ENABLE_GOOGLE_MOCK` | Liga um login Google de mentira, só para testes locais |

### API — `backend/.env` (copie de `backend/.env.example`)

| Variável | Para que serve | Obrigatória em produção? |
|---|---|---|
| `NODE_ENV`, `PORT` | Ambiente e porta (3001) | ✅ |
| `DATABASE_URL` | Conexão com o Postgres | ✅ |
| `JWT_SECRET` | Assina as sessões (32+ caracteres) | ✅ |
| `LGPD_ENCRYPTION_KEY`, `LGPD_HASH_SECRET` | Criptografia do CPF e do telefone (32+ caracteres) | ✅ |
| `CORS_ORIGIN` | Endereço do app que pode chamar a API (sem `*`) | ✅ |
| `APP_URL` | Endereço público do app (links dos e-mails) | ✅ |
| `SMTP_URL`, `MAIL_FROM` | Envio de e-mail (confirmação e nova senha) | ✅ |
| `GOOGLE_CLIENT_ID`, `ALLOW_GOOGLE_MOCK` | Login com Google real / de mentira | Opcional |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | IA real; sem chave, usa respostas locais | Opcional |
| `ENABLE_DEMO`, `DEMO_PASSWORD` | Liga a conta de demonstração | Opcional |
| `FIRECRAWL_API_KEY` | Cotações reais; sem chave, usa valores locais | Opcional |
| `NVOIP_CLIENT_ID`, `NVOIP_CLIENT_SECRET`, `NVOIP_INSTANCE`, `NVOIP_TEMPLATE_BILL_ID`, `NVOIP_TEMPLATE_SAVING_ID`, `NVOIP_TEMPLATE_VERIFY_ID` | Lembretes por WhatsApp (o número é confirmado por código antes) | Opcional |

Em `NODE_ENV=production`, a API **não sobe** se faltar alguma obrigatória ou se um segredo
repetir o valor de exemplo (`backend/src/config/env.ts`).

---

## ☁️ Deploy

**Atual: Vercel + Render**

- **API e banco no Render** (`render.yaml`): o Render lê o arquivo, cria o serviço `paggo-api`
  (pasta `backend/`) e o banco `paggo-db`. As variáveis marcadas `sync: false` são preenchidas no painel.
  As migrations rodam sozinhas ao subir.
- **App na Vercel** (`frontend/vercel.json`): com **Root Directory = `frontend`** nas configurações do projeto, a Vercel faz o build do Vite e repassa `/api/*` para a API no Render.

**Variáveis de produção (painel):**

- **Vercel** → `VITE_GOOGLE_CLIENT_ID` = Client ID do Google Cloud (pede redeploy: var `VITE_*` entra no build)
- **Render** (`paggo-api`, as `sync: false` do `render.yaml`) → `APP_URL` e `CORS_ORIGIN` = `https://paggo-roan.vercel.app` · `GOOGLE_CLIENT_ID` igual ao do front · `SMTP_URL` + `MAIL_FROM` (Brevo etc.) · `NVOIP_*` opcional
- **Google Cloud Console** → no Client ID, cadastrar `https://paggo-roan.vercel.app` em *Origens JavaScript autorizadas* (e `http://localhost:5173` para dev)

**Alternativa: Oracle Cloud (OCI)** em uma máquina só, com Docker + Caddy (HTTPS automático).
O passo a passo está em [`docs/DEPLOY_OCI.md`](docs/DEPLOY_OCI.md) (`docker-compose.prod.yml`, `.env.production.example`).

---

## 🔌 Rotas da API (todas em `/api`)

| Grupo | Rotas |
|---|---|

| Saúde | `GET /health` |
| Conta | `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/demo`, `/auth/logout`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/send-verification`, `/auth/verify-email` · `GET /auth/me` · `DELETE /auth/account` |
| Onboarding | `POST /onboarding` |
| Painel | `GET /dashboard/summary`, `/dashboard/evolution`, `/bills`, `/subscriptions`, `/reminders` |
| Transações | `GET/POST /transactions`, `PUT/DELETE /transactions/:id`, `PUT /transactions`, `GET /transactions/export`, `POST /transactions/import`, `GET/POST /accounts` |
| Cofrinhos | `GET/POST /piggy-banks`, `POST /piggy-banks/:id/deposit`, `/piggy-banks/:id/withdraw` |
| IA | `POST /ai/plan`, `POST /assistant/chat` |
| WhatsApp | `PUT /profile/phone`, `POST /reminders/whatsapp` |
| Mercado | `GET /market/quotes`, `/market/subscriptions`, `/market/news`, `/market/merchant` |

---

## ✅ Testes e CI

```bash
cd backend && npm test
```

Os testes não precisam de banco: usam armazenamento em memória.
O GitHub Actions (`.github/workflows/ci.yml`) roda em cada push e PR: lint, checagem de tipos e
build do app; testes e build da API.


---

## 📁 Estrutura

```
frontend/              App React (Vite)
  src/pages/           Telas (Auth, Onboarding, Dashboard, Transactions, Goals, Insights, Legal, Welcome)
  src/components/      Peças reaproveitadas: menu do topo, cartões de resumo, janelas e campos
  src/services/        Única parte que fala com a API e com o localStorage
  src/context/ hooks/  Estado compartilhado e lógicas reaproveitadas
  src/utils/           Formatação, datas, boletos e validações
  public/              Ícones, manifest e service worker
backend/               API Express
  src/routes/          Rotas
  src/repositories/    Acesso ao banco (Prisma) e versão em memória
  src/utils/           IA, LGPD, e-mail, WhatsApp, regras do plano grátis
  prisma/              Esquema e migrations do banco
  tests/               Testes da API (um arquivo por assunto)
docs/                  ROADMAP do hackathon, deploy na Oracle e especificações das telas
docker-compose.yml     Banco de desenvolvimento
docker-compose.prod.yml  Deploy completo na Oracle (Caddy + app + API + banco)
```

---

## 🗺️ O que ainda falta

- Tela de Configurações (tipo de letra e paleta)
- Pagamento do Premium
- Avisos "Me avise ao chegar em 80%" e "Me lembre todo dia 5"
- Categorias personalizadas (Pets, Beleza...)

---

## 👥 Equipe

| Pessoa | Papel |
|---|---|
| **Gabriel M. Severio** | Back-end, banco de dados, IA e deploy |
| **Gracielle Costa** | Front-end, design e UX, acessibilidade e pitch |
