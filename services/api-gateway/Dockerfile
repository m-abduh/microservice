FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY services/api-gateway/package*.json ./
RUN npm install --omit=dev
COPY services/api-gateway/src ./src
ENV PORT=3000
EXPOSE 3000
CMD ["node", "src/index.js"]
