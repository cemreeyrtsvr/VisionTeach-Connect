# 1) Build the React client (web/ → web/dist). shared/ is copied with the rest of the context (alias @shared).
FROM node:24-alpine AS web
WORKDIR /app
COPY web/package.json web/package-lock.json web/
RUN npm --prefix web ci
COPY . .
RUN mkdir -p shared && npm --prefix web run build

# 2) Runtime: API server + built client.
FROM node:24-alpine
RUN apk add --no-cache tzdata
WORKDIR /app
ENV NODE_ENV=production TZ=Europe/Istanbul DATA_DIR=/data PORT=3000
COPY package*.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY shared ./shared
COPY --from=web /app/shared ./shared
COPY --from=web /app/web/dist ./web/dist
VOLUME /data
EXPOSE 3000
CMD ["node", "server/index.js"]
