# ── Stage 1: Build ─────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

# Build-time arguments injected by docker-compose build args
# VITE_API_URL must be empty — browser uses relative paths (/api/decks).
# nginx proxies /api/* to the api container internally.
# A default of "/api" would produce double-path requests (/api/api/decks) → 404/permission errors.
ARG VITE_BACKEND=postgres
ARG VITE_API_URL=
ARG VITE_PB_URL=http://localhost:8090

ENV VITE_BACKEND=$VITE_BACKEND
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_PB_URL=$VITE_PB_URL

COPY package.json package-lock.json* ./
RUN npm ci

COPY . .
RUN npm run build

# ── Stage 2: Serve ─────────────────────────────────────────────────────────────
FROM nginx:1.27-alpine AS runner

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
