

FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

RUN npm run build
RUN npm run build:backend

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV DB_PATH=/app/data/vexra.db
ENV UPLOAD_DIR=/app/uploads

COPY package.json ./
RUN npm install --omit=dev

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-backend ./dist-backend

RUN mkdir -p /app/data /app/uploads \
    && chown -R node:node /app

USER node

EXPOSE 8080

CMD ["node", "dist-backend/server.mjs"]
