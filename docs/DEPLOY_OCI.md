# Deploy na Oracle OCI (VM única + Docker)

Arquitetura: Caddy (HTTPS automático) → frontend estático + proxy `/api` → API Node → PostgreSQL. Tudo em containers; só as portas 80/443 ficam públicas.

## 1. Criar a VM

- Console OCI → **Compute → Instances → Create Instance**
- Shape: **Ampere → VM.Standard.A1.Flex** (Always Free: até 4 OCPU ARM / 24 GB RAM). Alternativa: `VM.Standard.E2.1.Micro` (1 GB — mais justo).
- Imagem: **Ubuntu 22.04** ou **24.04**
- Rede: deixe o assistente criar a VCN; na **Security List** da subnet, libere ingress TCP **80 e 443** (e 22 só do seu IP, se quiser).

## 2. Preparar a VM (SSH)

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 git
sudo usermod -aG docker $USER   # deslogar e logar de novo depois
git clone <url-do-repo> Paggo && cd Paggo
git checkout main && git pull    # garantir que está no commit mais recente
```

## 3. Configurar variáveis

```bash
cp .env.production.example .env.production
nano .env.production
```

Preencha no mínimo:

| Variável | Valor |
|---|---|
| `POSTGRES_PASSWORD` | senha forte qualquer |
| `SITE_ADDRESS` | `seudominio.com` **ou** `:80` para testar por IP sem domínio |
| `APP_URL` / `CORS_ORIGIN` | `https://seudominio.com` (ou `http://IP` se `:80`) |
| `JWT_SECRET`, `LGPD_ENCRYPTION_KEY`, `LGPD_HASH_SECRET` | `openssl rand -hex 32` cada |
| `SMTP_URL`, `MAIL_FROM` | SMTP transacional — **obrigatório**, a API não sobe sem |
| `ENABLE_DEMO` | `true` se quiser a conta demo na apresentação |

Se `SITE_ADDRESS` for um domínio: crie um **registro A** no DNS apontando para o IP público da VM **antes** do deploy — o Caddy emite o certificado Let's Encrypt sozinho na primeira subida.

## 4. Subir

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

O primeiro build demora alguns minutos (npm install das duas imagens). A API roda `prisma migrate deploy` automaticamente na subida.

## 5. Verificar

```bash
docker compose -f docker-compose.prod.yml ps          # 3 containers healthy
docker compose -f docker-compose.prod.yml logs -f api # logs da API
curl http://localhost/api/health                       # {"database":"connected"}
```

Abra `https://seudominio.com` (ou `http://IP` se `:80`).

## 6. Atualizar depois

```bash
git pull
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Migrations novas rodam sozinhas no boot da API.

## Notas

- **Backup do banco**: `docker exec paggo-db pg_dump -U paggo paggo > backup.sql`
- **Banco não é exposto**: sem porta pública — só a rede interna do compose fala com ele.
- **Sem domínio**: use `SITE_ADDRESS=:80` e acesse por `http://IP`. Sem HTTPS o cookie de sessão funciona, mas o Google OAuth e o Nvoip podem exigir HTTPS — para a apresentação, domínio (até um gratuito do DuckDNS) é recomendado.
- **Shape Micro (1 GB)**: se a VM for E2.1.Micro, o build das imagens pode sofrer — construa localmente e suba com `docker save`/`docker load`, ou use o Ampere A1.
