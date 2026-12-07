FROM node:20-alpine
WORKDIR /app
RUN apk add --no-cache python3 make g++
COPY services/category-service/package*.json ./
RUN npm install --omit=dev
COPY services/category-service/src ./src
ENV PORT=3005
EXPOSE 3005
CMD ["node", "src/index.js"]
