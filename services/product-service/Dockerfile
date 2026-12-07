FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY services/product-service/package*.json ./
RUN npm install --omit=dev
COPY services/product-service/src ./src
COPY proto ./proto
ENV PORT=3003
ENV GRPC_PORT=50053
EXPOSE 3003 50053
CMD ["node", "src/index.js"]
