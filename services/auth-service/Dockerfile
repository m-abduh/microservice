FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY services/auth-service/package*.json ./
RUN npm install --omit=dev
COPY services/auth-service/src ./src
ENV PORT=3001
EXPOSE 3001
CMD ["node", "src/index.js"]
