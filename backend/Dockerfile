# syntax=docker/dockerfile:1
# Backend Paggo — Node 22 + Express + Prisma/PostgreSQL.
# O estágio runtime reaproveita o node_modules do build (inclui o client Prisma
# gerado e a CLI para `migrate deploy`), evitando problemas de geração em imagem
# sem devDependencies.

FROM node:22-alpine AS build
WORKDIR /app

# Prisma precisa de OpenSSL no Alpine.
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
RUN npx prisma generate && npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app

RUN apk add --no-cache openssl

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma

EXPOSE 3001

# migrate deploy é idempotente: sobe junto com a API (mesmo fluxo do render.yaml).
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
