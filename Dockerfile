# One box with the website and the API inside. Works on Render, Cloud Run, or any Docker host.

# Step 1: install packages and build the React website
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev
COPY . .
RUN npm run build

# Step 2: a clean box with only what is needed to run
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/packages packages
COPY --from=build /app/apps/api apps/api
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
CMD ["node", "apps/api/src/server.js"]
