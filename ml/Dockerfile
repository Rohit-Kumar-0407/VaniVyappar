FROM python:3.11-slim

WORKDIR /app

COPY requirements-service.txt ./
RUN pip install --no-cache-dir -r requirements-service.txt

COPY . /app

ENV ML_MODEL_DIR=artifacts/v1 \
    ML_PORT=8001

EXPOSE 8001

CMD ["uvicorn", "service.app:app", "--host", "0.0.0.0", "--port", "8001"]
