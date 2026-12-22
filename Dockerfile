FROM docker.io/library/node:26-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts

# Distroless: no shell and no package manager. Its entrypoint is `node`, so it
# runs as PID 1 and receives SIGTERM directly.
FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:1999add58ac3e8267655ac284abb7a518edd4bc39c2d41fa77beb50844421661
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
# Numeric, so that Kubernetes can verify it is not root.
USER 10001:10001
EXPOSE 8080
# Node runs the TypeScript files directly (type stripping): there is no build step.
CMD ["src/server.ts"]
