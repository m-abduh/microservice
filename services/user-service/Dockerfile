FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY services/user-service/package*.json ./
RUN npm install --omit=dev
COPY services/user-service/src ./src
COPY proto ./proto
ENV PORT=3002
ENV GRPC_PORT=50052
EXPOSE 3002 50052
CMD ["node", "src/index.js"]
