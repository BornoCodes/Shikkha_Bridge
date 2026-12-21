FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run api:build && npm run build

FROM node:24-bookworm-slim AS api
WORKDIR /app
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node --from=build /app/server/build ./server/build
USER node
CMD ["npm","run","api"]

FROM nginx:alpine AS web
COPY --chown=nginx:nginx --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
