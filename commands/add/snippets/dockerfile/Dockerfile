FROM oven/bun:1.5.0-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ARG ENTRYPOINT=index.ts
RUN bun compile "$ENTRYPOINT" --outfile /app/server

FROM alpine:3.24.4 AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN apk add --no-cache ca-certificates libstdc++
COPY --from=build /app/server ./server
USER 1000:1000
CMD ["./server"]
