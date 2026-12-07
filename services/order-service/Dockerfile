FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY services/order-service/package*.json ./
RUN npm install --omit=dev
COPY services/order-service/src ./src
COPY proto ./proto
ENV PORT=3004
EXPOSE 3004
CMD ["node", "src/index.js"]
