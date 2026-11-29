

FROM node:22-bookworm-slim AS builder

WORKDIR /app

RUN apt-get update && apt-get install -y python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install

COPY backend ./backend
COPY tsconfig.json ./

RUN npm run build:backend

FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV DB_PATH=/app/data/vexra.db
ENV UPLOAD_DIR=/app/uploads

RUN apt-get update && apt-get install -y python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json ./
RUN npm install --omit=dev

COPY --from=builder /app/dist-backend ./dist-backend

RUN mkdir -p /app/data /app/uploads \
    && chown -R node:node /app

USER node

EXPOSE 8080

CMD ["node", "dist-backend/server.mjs"]
