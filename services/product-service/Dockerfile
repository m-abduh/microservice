FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY services/product-service/package*.json ./
RUN npm install --omit=dev
COPY services/product-service/src ./src
COPY proto ./proto
ENV PORT=3003
ENV GRPC_PORT=50053
EXPOSE 3003 50053
CMD ["node", "-r", "./src/otel.js", "src/index.js"]
