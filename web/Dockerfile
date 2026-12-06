# Image du front pour docker compose : build Vite, puis nginx sert dist/ et relaie /api.
# En production, le front est déployé sur Cloudflare Pages : cette image sert au local.

FROM node:22-alpine AS build
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Vide : le front appelle /api sur sa propre origine, relayé par nginx.
ARG VITE_API_URL=
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /web/dist /usr/share/nginx/html
EXPOSE 80
