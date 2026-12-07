FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY services/user-service/package*.json ./
RUN npm install --omit=dev
COPY services/user-service/src ./src
COPY proto ./proto
ENV PORT=3002
ENV GRPC_PORT=50052
EXPOSE 3002 50052
CMD ["node", "-r", "./src/otel.js", "src/index.js"]
