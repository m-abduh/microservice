FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY services/api-gateway/package*.json ./
RUN npm install --omit=dev
COPY services/api-gateway/src ./src
COPY proto ./proto
ENV PORT=3000
EXPOSE 3000
CMD ["node", "-r", "./src/otel.js", "src/index.js"]
