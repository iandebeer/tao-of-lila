FROM docker.io/library/nginx:stable-alpine
RUN apk add --no-cache ca-certificates
COPY deployment/main-gateway/server.conf.template /opt/leela-gateway/server.conf.template
COPY deployment/main-gateway/start.sh /opt/leela-gateway/start.sh
RUN PORT=8080 LEELA_GATEWAY_VALIDATE_ONLY=1 sh /opt/leela-gateway/start.sh
EXPOSE 8080
CMD ["sh", "/opt/leela-gateway/start.sh"]
