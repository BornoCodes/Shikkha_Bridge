FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install --no-install-recommends -y ffmpeg && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=10001:10001 app.py .
COPY --chown=10001:10001 shikkha_ai ./shikkha_ai
USER 10001
CMD ["uvicorn","app:app","--host","0.0.0.0","--port","8000"]
