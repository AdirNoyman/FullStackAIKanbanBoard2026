# Stage 1: Build Next.js frontend
FROM node:22-slim AS frontend-builder

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN STATIC_EXPORT=true npm run build

# Stage 2: Python backend with uv
FROM python:3.12-slim

WORKDIR /app

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Copy backend
COPY backend/ ./backend/

# Copy frontend static output
COPY --from=frontend-builder /app/frontend/out ./backend/frontend_dist/

# Install dependencies
WORKDIR /app/backend
RUN uv pip install --system -r requirements.txt

# Create data directory
RUN mkdir -p /app/data

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
