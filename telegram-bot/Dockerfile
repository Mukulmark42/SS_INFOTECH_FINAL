# Build from repository root:
#   docker build -f telegram-bot/Dockerfile -t ss-infotech-telegram-bot .
FROM node:20-bookworm-slim

# Install Chromium + fonts needed for accurate A4 salary slip PDF rendering
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    ca-certificates \
    fonts-liberation \
    fonts-dejavu-core \
    fonts-noto-core \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium \
    PORT=8080

WORKDIR /app

# Install bot dependencies first for better Docker layer caching
COPY telegram-bot/package*.json ./telegram-bot/
RUN cd telegram-bot && npm install --omit=dev

# Copy shared payslip rendering engine from main repo + bot source
COPY js/salary-slip-engine.js ./js/salary-slip-engine.js
COPY telegram-bot/src ./telegram-bot/src

# Run as non-root user
RUN chown -R node:node /app
USER node

WORKDIR /app/telegram-bot
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/index.js"]
