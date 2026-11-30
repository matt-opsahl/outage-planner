FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8796 DATA_DIR=/data
COPY package.json ./
COPY server ./server
COPY public ./public
EXPOSE 8796
CMD ["node", "server/server.mjs"]
