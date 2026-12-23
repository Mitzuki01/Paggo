# 🎤 Banca do Hackathon — Respostas Técnicas (Gabriel · Dia 9)

> Guia de bolso para responder perguntas técnicas da banca: arquitetura, LGPD,
> segurança, IA e custos de escala. Tudo aqui bate com o código — cite arquivos
> se perguntarem "onde isso está?".

---

## ✅ Checklist de 5 minutos antes da demo

1. **Acordar a API** (Render free dorme após ~15 min sem tráfego — o cold start
   leva ~30s e parece "app travado"):
   `curl https://paggo-api-15j6.onrender.com/api/health` → esperar `200`.
   Melhor: deixar um monitor gratuito (UptimeRobot/cron-job.org) pingando
   `/api/health` a cada 10 min no dia da apresentação.
2. Confirmar o health: `{"status":"ok","database":"connected"}`.
3. Entrar pela **conta demo** (1 clique) — o seed é recriado a cada login, então
   a tela sempre abre no estado perfeito da Júlia.
4. Rodar os 7 passos uma vez no celular e uma vez no modo escuro.
5. Deixar os logs do Render abertos numa aba (ver "Monitoramento" abaixo).

---

## 🏗️ Arquitetura em 30 segundos

```
Navegador (React 19 + Vite, hospedado na Vercel)
   └── /api/* → rewrite da Vercel → API no Render
          Express 5 + TypeScript (backend/)
            ├── PostgreSQL 16 via Prisma 6 (Render, plano free)
            ├── Gemini 3 Flash via REST puro (sem SDK)
            ├── Firecrawl (cotações e preços de assinaturas — opcional)
            └── Nvoip (lembretes de boleto no WhatsApp — opcional)
```

- **Por que monólito Express?** Hackathon: um serviço só é mais fácil de
  implantar, depurar e demonstrar. As rotas já estão separadas por domínio
  (`backend/src/routes/`), então extrair microsserviços depois é trivial.
- **Por que Gemini via REST e não SDK?** Uma dependência a menos e controle
  total do payload (inclusive o `thinkingBudget: 0` do Gemini 3, que evita
  respostas cortadas). Ver `backend/src/utils/ai.ts`.
- **Por que Prisma?** Migrations versionadas + tipos gerados — o schema é a
  fonte da verdade (`backend/prisma/schema.prisma`).
- **Camada de repositórios** (`backend/src/repositories/`): as rotas falam com
  interfaces `UserStore`/`TransactionStore`. Tem implementação Prisma **e**
  em memória — se o Postgres cair, a API sobe mesmo assim e a demo não morre.

## 🔒 LGPD (a pergunta mais provável)

**"Como vocês tratam dados pessoais?"**

- **Criptografia em repouso**: CPF, data de nascimento e telefone ficam
  criptografados com **AES-256-GCM** (autenticado — detecta adulteração).
  `backend/src/utils/lgpd.ts` + colunas `*_encrypted` no schema.
- **Índice cego**: o CPF também gera um HMAC-SHA256 para checar duplicidade
  **sem nunca armazenar ou consultar o número em texto puro** (`cpfHash`).
- **A IA nunca vê dados pessoais**: `sanitizeForAi()` monta o contexto só com
  números e categorias (renda, totais, limites, progresso de metas). Sem nome,
  e-mail, CPF ou IDs. Regra testada em `backend/tests/`.
- **Telefone mascarado na API**: a UI recebe `+55 •••• 1234`, nunca o número.
- **Direito de exclusão**: `DELETE /auth/account` apaga a conta e o logout
  limpa caches do navegador.
- **Consentimento**: `termsAcceptedAt` registra quando os Termos foram aceitos.
- **CPF conferido na fonte oficial**: no cadastro, CPF + data de nascimento são
  validados na base da Receita Federal via **API Consulta CPF do Serpro**
  (`/consulta-cpf-df/v3`, OAuth2). CPF inexistente ou com pendência é recusado
  com mensagem amigável; sem credenciais ou com a API fora, vale o dígito
  verificador — o cadastro nunca trava. `backend/src/utils/serpro.ts`.

**"E se vazar o banco?"** → CPF/telefone/nascimento são ilegíveis sem a chave
(`LGPD_ENCRYPTION_KEY`, só no servidor). Senhas são bcrypt — não revertem.

## 🛡️ Segurança (perguntas rápidas)

| Pergunta | Resposta curta |
|---|---|
| Senhas? | bcrypt (custo 10), nunca em texto puro |
| Sessão? | JWT em cookie `httpOnly` (web) ou `Bearer`; revogação no logout |
| CSRF? | Mudanças via cookie exigem cabeçalho próprio do app |
| Brute force? | Rate limit por IP no `/auth` + por e-mail no login |
| Headers? | `helmet` em todas as respostas |
| CORS? | Lista explícita por env; curinga `*` **proibido** em produção |
| Config errada? | `env.ts` valida tudo no boot e **derruba a API** se segredos fracos/ausentes em produção |
| Conta demo? | Somente leitura no servidor — jurados não conseguem apagar o seed |

## 🤖 IA (Gemini)

**"Como a IA funciona?"**
- Dois recursos: **Plano com IA** (`POST /api/ai/plan`, resposta JSON estruturada
  em cards de ação) e **Assistente** (`POST /api/assistant/chat`).
- System prompt com guardrails: proibido "CDI", "amortização", "fluxo de caixa";
  respostas curtas e coloquiais, com os números reais do usuário.
- **Fallback determinístico**: sem chave, sem internet ou timeout (15s), a API
  monta a resposta localmente com os mesmos dados (`buildLocalPlan` /
  `buildLocalChatReply`). A demo **nunca** depende da cota do Gemini.
- Cota do plano grátis (1 plano e limite de perguntas/mês) é aplicada no
  servidor — não dá para burlar pelo DevTools.

## 💰 Custos e escala

**"Quanto custa rodar isso hoje?"** → **R$ 0.** Vercel free + Render free +
Postgres free + Gemini free tier. O custo real é o cold start (~30s) — mitigado
com ping de health. A consulta Serpro é cobrada por chamada (centavos) —
opcional, e cada consulta só acontece uma vez por cadastro.

**"E se entrarem 10 mil usuários?"**
- Primeiro gargalo: plano free (512 MB, CPU compartilhada, cold start) →
  upgrade para instância paga (~US$ 7/mês) resolve.
- Rate limit e tokens revogados são **em memória** — com mais de 1 instância,
  movem para Redis (já anotado no código como trade-off consciente).
- Scheduler de WhatsApp (1 tick/dia) → fila (BullMQ/SQS) na escala.
- Postgres free → instância gerenciada com backups; schema já é relacional e
  indexado por usuário.
- Gemini: custo por token, prompts curtos (~1–2k tokens) → centavos por usuário/mês.

## 📊 Monitoramento (o item "logs" do Dia 9)

- **Logs ao vivo**: painel do Render → serviço `paggo-api` → aba **Logs**.
  Cada requisição gera uma linha `[paggo] POST /api/... -> 200 (12ms)`
  (`backend/src/middleware/requestLog.ts`). Health checks não poluem o log.
- **Saúde**: `GET /api/health` responde `database: connected|memory` — o Render
  usa esse endpoint e reinicia o serviço se falhar.
- **Erros**: o handler global loga `[paggo-backend]` + stack nos mesmos logs.
- **Banco**: métricas do Postgres no painel do Render (conexões, CPU, disco).

**Fala pronta se perguntarem de observabilidade:**
> "Hoje monitoramos pelo health check do Render e logs estruturados por
> requisição. Na escala, plugaríamos APM (ex.: Sentry/OpenTelemetry) — a API já
> é stateless, então é só adicionar o agente."

## 🗣️ Termos para usar (e evitar) na banca

- Falar: "contexto anonimizado", "índice cego", "somente números e categorias".
- A demo é à prova de falhas em **3 camadas** — vale dizer isso em voz alta:
  seed recriado a cada login + IA local sem internet + store em memória sem banco.
