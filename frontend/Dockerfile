# Production image: builds the app, then serves it with nginx (used by ../compose.prod.yml).
FROM node:22-slim AS build
ARG VITE_PRESENCE_HEARTBEAT=false
ENV VITE_PRESENCE_HEARTBEAT=${VITE_PRESENCE_HEARTBEAT}
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
