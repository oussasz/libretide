# Build from the top of the repository: docker build -f server/Dockerfile -t libretide .
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787 HOST=0.0.0.0 DATA=/data
COPY server/package.json server/package-lock.json server/
RUN npm ci --prefix server --omit=dev && mkdir /data && chown node:node /data
COPY package.json index.html style.css ./
COPY src src
COPY vendor vendor
COPY assets assets
COPY server/*.js server/
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s CMD wget -qO- http://127.0.0.1:8787/api/health || exit 1
CMD ["node", "server/index.js"]
