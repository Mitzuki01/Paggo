# syntax=docker/dockerfile:1
# Frontend Paggo — build Vite estático servido pelo Caddy (que também faz o
# proxy /api → container da API). VITE_API_URL fica vazio de propósito: o app
# chama /api same-origin e o Caddy encaminha.

FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM caddy:2-alpine AS runtime
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

EXPOSE 80 443
