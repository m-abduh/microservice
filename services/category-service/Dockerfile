FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY services/category-service/package*.json ./
RUN npm install --omit=dev
COPY services/category-service/src ./src
COPY proto ./proto
ENV PORT=3005
ENV GRPC_PORT=50055
EXPOSE 3005 50055
CMD ["node", "-r", "./src/otel.js", "src/index.js"]
