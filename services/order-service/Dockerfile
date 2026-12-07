FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY services/order-service/package*.json ./
RUN npm install --omit=dev
COPY services/order-service/src ./src
COPY proto ./proto
ENV PORT=3004
ENV GRPC_PORT=50054
EXPOSE 3004 50054
CMD ["node", "-r", "./src/otel.js", "src/index.js"]
