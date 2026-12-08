FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci --no-audit --no-fund

FROM deps AS build
COPY nuxt.config.ts ./
COPY app ./app
COPY public ./public
COPY server ./server
COPY shared ./shared
RUN npm run build

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates tesseract-ocr \
    && rm -rf /var/lib/apt/lists/* \
    && install -d -o node -g node /app/.data
ENV NODE_ENV=production \
    NITRO_HOST=0.0.0.0 \
    NITRO_PORT=3000 \
    MENU_DATA_DIR=/app/.data/family
COPY --from=build --chown=node:node /app/.output ./.output
COPY --chown=node:node models ./models
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=8s --start-period=30s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/api/menu').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", ".output/server/index.mjs"]
