FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py .
COPY templates ./templates
COPY public ./public

RUN useradd --create-home --uid 10001 appuser
USER appuser

ENV PORT=8080
CMD exec gunicorn --bind :${PORT} --workers 1 --threads 4 --timeout 30 app:app
