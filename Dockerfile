# Multi-stage Dockerfile for threaded-backend

# Build stage
FROM node:20.19-alpine AS builder
WORKDIR /app

# Install build dependencies
COPY package.json package-lock.json ./
RUN npm ci --production=false

# Copy source and generate prisma client
COPY . .
RUN DATABASE_URL="postgresql://threaded:pass@localhost:5432/threaded" npx prisma generate

# Production stage
FROM node:20.19-alpine AS runner
WORKDIR /app

# Install production deps
COPY package.json package-lock.json ./
RUN npm ci --production

# Copy only runtime files and the generated Prisma client.
COPY --from=builder /app/index.js ./index.js
COPY --from=builder /app/server.js ./server.js
COPY --from=builder /app/lib ./lib
COPY --from=builder /app/middleware ./middleware
COPY --from=builder /app/routes ./routes
COPY --from=builder /app/generated/prisma ./generated/prisma

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "server.js"]
