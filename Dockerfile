FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node app/ ./app/
COPY --chown=node:node server.mjs recipe-source.mjs recipe-source-model.mjs cloudflare-examples.mjs ingredient-discovery.mjs video-analysis.mjs ./
COPY --chown=node:node stir-next/ ./stir-next/
USER node
ENV PORT=3000 BIND_HOST=0.0.0.0
EXPOSE 3000
CMD ["node", "server.mjs"]
