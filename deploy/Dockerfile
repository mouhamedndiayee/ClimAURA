FROM python:3.12-slim
WORKDIR /app
COPY . /app
RUN mkdir -p /app/server/cache
ENV PORT=8080 HOST=0.0.0.0
EXPOSE 8080
CMD ["python", "server/app.py"]
