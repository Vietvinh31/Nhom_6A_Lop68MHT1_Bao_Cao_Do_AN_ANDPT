FROM node:22-bookworm AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg curl ca-certificates python3 python3-venv && rm -rf /var/lib/apt/lists/*
RUN curl -fL https://github.com/shaka-project/shaka-packager/releases/download/v3.9.3/packager-linux-x64 -o /usr/local/bin/packager && chmod 755 /usr/local/bin/packager
COPY package.json package-lock.json ./
COPY apps/user-web/package.json apps/user-web/package.json
COPY apps/admin-web/package.json apps/admin-web/package.json
RUN npm ci --no-audit --no-fund
COPY . .
RUN python3 -m venv /opt/research && /opt/research/bin/pip install --no-cache-dir -r research/requirements.txt
ENV API_INTERNAL_URL=http://api:4000
RUN npx prisma generate --schema packages/database/schema.prisma && node scripts/checks.mjs --build
ENV NODE_ENV=production HOST=0.0.0.0 PACKAGER_PATH=/usr/local/bin/packager PYTHON_PATH=/opt/research/bin/python
CMD ["node", "dist/apps/api/src/main.js"]
