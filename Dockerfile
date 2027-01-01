# The public demo: the demonstration pages only. No Produck, no Claude Code, no keys.
FROM node:22-bookworm-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM python:3.12-slim-bookworm
WORKDIR /app
COPY --from=web /usr/local/bin/node /usr/local/bin/node
RUN pip install --no-cache-dir uv
COPY backend/pyproject.toml backend/uv.lock backend/
RUN cd backend && uv sync --frozen --no-dev
COPY backend/ backend/
COPY corpus/ corpus/
COPY docs/ docs/
COPY deploy/start.sh deploy/start.sh
COPY --from=web /app/web web/
ENV NEXT_TELEMETRY_DISABLED=1
RUN useradd --create-home demo && mkdir -p data && chown -R demo /app/data /app/web/.next
USER demo
CMD ["./deploy/start.sh"]
