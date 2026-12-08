FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci || npm install

# Build both the frontend and backend from the same source revision.
# .dockerignore excludes node_modules, generated dist folders, local data, uploads and secrets.
COPY . .
RUN npm run build && npm run build:backend

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV DB_PATH=/app/data/vexra.db
ENV UPLOAD_DIR=/app/uploads

COPY vexra-backend/package.json vexra-backend/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-backend ./dist-backend

RUN mkdir -p /app/data /app/uploads && chown -R node:node /app

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/api/health').then((r)=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "dist-backend/server.cjs"]
