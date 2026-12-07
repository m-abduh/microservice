FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY services/auth-service/package*.json ./
RUN npm install --omit=dev
COPY services/auth-service/src ./src
COPY proto ./proto
ENV PORT=3001
ENV GRPC_PORT=50051
EXPOSE 3001 50051
CMD ["node", "-r", "./src/otel.js", "src/index.js"]
