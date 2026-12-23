# Paggo

App web de finanças pessoais: "Seu dinheiro, simples de ver e fácil de planejar".
Hackathon, Trilha 05 (Pagamentos & Finanças). Equipe: Gabriel (back-end, banco, IA, deploy)
e Gracielle (front-end, design/UX, acessibilidade, pitch).

Público geral, incluindo pessoas mais velhas. Personas: Júlia (22, conta de demonstração, Premium),
Carlos (38, metas), Seu Roberto (idoso, boletos e acessibilidade), Ana (MEI), Marcos (benefício B2B).

## Comandos

- Banco: `docker compose up -d` (Postgres 16, container `paggo-postgres`, porta 5432)
- API: `cd backend && npm run dev` (porta 3001) · testes: `cd backend && npm test` (em memória, sem banco)
- App: `cd frontend && npm run dev` (porta 5173; o Vite repassa `/api` para a 3001)
- Checagens do app (em `frontend/`): `npm run lint`, `npx tsc -b`, `npm run build`
- Migrations: `cd backend && npx prisma migrate dev`

## Stack

- Front (`frontend/`): React 19 + TypeScript + Vite 8, CSS Modules, Tailwind 4, Recharts, Motion.
  Fontes Manrope (padrão) e Lexend (botão "Aa"), servidas pelo próprio app com `@fontsource-variable`. NÃO usar Google Fonts (atrasa a tela e envia o IP do usuário ao Google).
- API (`backend/`): Node + Express 5 + Prisma 6 + Zod + JWT. Rotas em `backend/src/routes/`.
- IA: Gemini via REST em `backend/src/utils/ai.ts`, com respostas locais de reserva sem chave.
- WhatsApp: Nvoip (`backend/src/utils/nvoip.ts`, `billReminderScheduler.ts`), opcional.
- CPF: validado na Receita via Serpro (`backend/src/utils/serpro.ts`), opcional —
  sem credenciais vale o dígito verificador local.
- Deploy: API + banco no Render (`render.yaml`, pasta `backend`), app na Vercel (`frontend/vercel.json`, Root Directory = `frontend`).
  Alternativa: Oracle Cloud com Docker + Caddy (`docs/DEPLOY_OCI.md`).

## Estrutura

- `frontend/` app React · `backend/` API · `docs/` ROADMAP histórico, deploy na Oracle e especificações das telas.
- Componentes compartilhados em `frontend/src/components/`; utilitários em `frontend/src/utils/` (não importar de `pages/` para fora).

## Regras de código

- Só `frontend/src/services/` fala com a API e com o localStorage.
- Mudar o nome de uma chave do localStorage faz o app perder o que já estava salvo no navegador.
- Regras do plano grátis existem nos dois lados e precisam bater:
  `frontend/src/data/plans.ts` (app) e `backend/src/utils/planLimits.ts` (servidor).
- CPF e telefone são guardados criptografados (`backend/src/utils/lgpd.ts`). A IA nunca recebe dados pessoais.
- NÃO mexer no login/conexão com Google: depende só da configuração do Client ID no deploy.
- Nunca commitar `.env` nem segredos.

## Visual (não reabrir sem pedirem)

- Paleta ROXA: primário #6D28D9, #7C3AED, gradiente #9333EA, roxo escuro #2E1065,
  lilás claro #EDE9FE, fundo escuro #0E0920, theme-color #4c1d95. Nada de verde ou anil.
- Manter o estilo visual atual. Ajustes pontuais sim, redesign geral não.
- Menu de navegação no TOPO (não lateral). Margens laterais: `--side: clamp(24px, 4.5vw, 64px)`.
- Login: painel roxo à esquerda (foto do cofrinho + cartões), formulário à direita.
  O painel não muda de tamanho com A-/A+/Aa.
- Visual limpo, que não pareça feito por IA.

## Linguagem e regras de tela

- Textos simples, sem "juridiquês" nem "financês", pensados para pessoas mais velhas.
- Comparação entre meses SEMPRE em reais, nunca em %: "▲ R$ 3.050 vs setembro", "= Igual a outubro".
  O mês atual compara com o mesmo período do mês anterior.
- Limites: até 80% "Tranquilo", 80–99% "Atenção", 100%+ "Estourou".
- Termos e Privacidade abrem por cima da tela (`#termos` / `#privacidade`), no tema do app.

## Produto (decisões tomadas)

- Freemium. Premium R$ 23,90/mês, só mensal. Pagamento ainda não existe.
- Grátis: limites em 3 categorias, 3 assinaturas, 3 boletos, 3 metas em andamento,
  gráfico de 3 meses, 1 plano da IA por mês. Premium: sem teto, 12 meses, chat com 10 perguntas/mês.
- Cadastro em 2 passos ("Sua conta" → "Sobre você"). Sem RG, sem envio de documentos,
  só maiores de 18. Renda é pedida no onboarding, não no cadastro.
- Onboarding em 7 passos; só a renda é obrigatória.
- Acessibilidade grátis para todos: modo escuro, paletas para daltônicos, A-/A+, Aa.
  Tema, tamanho da letra, tipo de letra e paleta ficam na tela de Configurações (engrenagem do topo).

## Antes de dizer que está pronto

Testar no navegador nos modos claro, escuro e celular.
