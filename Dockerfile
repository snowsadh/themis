FROM node:22-bookworm-slim AS frontend
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --include=dev
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./backend/
COPY utils/data/cases.json ./utils/data/cases.json
COPY --from=frontend /build/dist ./frontend/dist/
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn backend.preview:app --host 0.0.0.0 --port ${PORT:-10000}"]
