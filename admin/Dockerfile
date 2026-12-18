FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY admin/package.json admin/package-lock.json /app/admin/
RUN npm ci --omit=dev --prefix /app/admin \
  && npm cache clean --force

COPY admin/src /app/admin/src
COPY admin/public /app/admin/public
COPY admin/scripts/start-local.js /app/admin/scripts/start-local.js
COPY v2 /app/v2
COPY assets/img /app/assets/img
COPY assets/video /app/assets/video
COPY css /app/css
COPY js /app/js
COPY zipstring-ds /app/zipstring-ds
COPY old /app/old
COPY pages /app/pages
COPY b2b /app/b2b
COPY ver2 /app/ver2
COPY favicon.svg robots.txt switch.css switch.js /app/

ENV NODE_ENV=production
EXPOSE 3103
CMD ["node", "admin/src/server.js"]
