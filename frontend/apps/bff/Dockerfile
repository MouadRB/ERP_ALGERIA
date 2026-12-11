FROM node:20-alpine
WORKDIR /app
# Without this, the BFF loads .env.development, where USE_MOCK=true.
ENV NODE_ENV=production
COPY package.json ./
RUN npm install
COPY src ./src
EXPOSE 4000
CMD ["node", "src/index.js"]
