# syntax=docker/dockerfile:1.7
# ---------------------------------------------------------------------------
# Don Don HSK — production image for Google Cloud Run
# One container serves the built web app (dist/) AND the API (server.ts):
# same origin, so login, BinBin AI, class codes and grading all work.
# ---------------------------------------------------------------------------

FROM node:22-slim AS base
WORKDIR /app
# The repo is locked with bun.lock (same version as CI)
RUN npm install -g bun@1.4.4 && npm cache clean --force

# ---- Build web app + server bundle ----------------------------------------
FROM base AS build
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
# Public reCAPTCHA Enterprise site key for Firebase App Check (REQUIRED in
# production; baked into the Vite client bundle at build time).
# NEVER pass runtime secrets (GEMINI_API_KEY, RATE_LIMIT_HMAC_SECRET) as build args.
ARG VITE_RECAPTCHA_ENTERPRISE_SITE_KEY
RUN set -eu; \
    TRIMMED="$(printf '%s' "${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY:-}" | tr -d '[:space:]')"; \
    LOWER="$(printf '%s' "${TRIMMED}" | tr '[:upper:]' '[:lower:]')"; \
    if [ -z "${TRIMMED}" ] || [ "${#TRIMMED}" -lt 20 ] || [ "${LOWER}" = "disabled" ] || [ "${LOWER}" = "false" ] || [ "${LOWER}" = "none" ]; then \
      echo "ERROR: VITE_RECAPTCHA_ENTERPRISE_SITE_KEY build-arg is required (>= 20 chars) for production Firebase App Check." >&2; \
      exit 1; \
    fi
ENV VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=${VITE_RECAPTCHA_ENTERPRISE_SITE_KEY}
# Public, build-time only values read via import.meta.env (canonical URL, Sentry DSN).
ARG VITE_SITE_URL=""
ARG VITE_SENTRY_DSN=""
ENV VITE_SITE_URL=${VITE_SITE_URL} VITE_SENTRY_DSN=${VITE_SENTRY_DSN}
RUN bun run build \
    && test -f /app/dist/index.html \
    && test -f /app/dist-server/server.js

# ---- Production dependencies only -----------------------------------------
FROM base AS prod-deps
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# ---- Runtime ---------------------------------------------------------------
FROM node:22-slim AS runtime
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY package.json firebase-applet-config.json ./
USER node
EXPOSE 8080
CMD ["node", "dist-server/server.js"]
