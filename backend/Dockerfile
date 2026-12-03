FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
# FUN-003: documentos dos funcionários; o volume herda o dono desta pasta.
RUN mkdir -p /var/lib/doiscoracoes/arquivos && chown node:node /var/lib/doiscoracoes/arquivos
USER node
EXPOSE 3333
CMD ["node", "src/main.ts"]
