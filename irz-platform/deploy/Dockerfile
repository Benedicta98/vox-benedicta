# syntax=docker/dockerfile:1
# Built from the repository's root:  docker build -f irz-platform/deploy/Dockerfile .

FROM node:24-alpine AS web
WORKDIR /web
COPY irz-platform/web/package.json irz-platform/web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY irz-platform/web/ ./
RUN npm run build

FROM eclipse-temurin:21-jdk-alpine AS server
WORKDIR /src/irz-platform/server
COPY irz-platform/server/gradle ./gradle
COPY irz-platform/server/gradlew irz-platform/server/*.kts irz-platform/server/gradle.properties ./
COPY repertoire-tracker/core/domain/build.gradle.kts /src/repertoire-tracker/core/domain/build.gradle.kts
RUN --mount=type=cache,target=/root/.gradle ./gradlew --no-daemon --console=plain dependencies > /dev/null
COPY repertoire-tracker/core/domain/src/main /src/repertoire-tracker/core/domain/src/main
COPY irz-platform/server/src/main ./src/main
RUN --mount=type=cache,target=/root/.gradle ./gradlew --no-daemon --console=plain installDist && cp -r build/install/irz /irz

FROM eclipse-temurin:21-jre-alpine AS java

# PostgreSQL's own image brings pg_dump and pg_restore of the right version, for the backups.
FROM postgres:18-alpine AS app
RUN addgroup -S -g 10001 irz && adduser -S -u 10001 -G irz -h /app irz && mkdir -p /data && chown irz:irz /data
COPY --from=java /opt/java/openjdk /opt/java/openjdk
COPY --from=server /irz /app
COPY --from=web /web/dist /app/web
ENV JAVA_HOME=/opt/java/openjdk PATH="/opt/java/openjdk/bin:$PATH" IRZ_WEB_DIR=/app/web IRZ_DATA_DIR=/data

# One short run while building: what Java learns about the classes makes every later start twice as fast.
FROM app AS warm
COPY irz-platform/deploy/warm.sh /warm.sh
USER postgres
RUN sh /warm.sh

FROM app
COPY --from=warm /tmp/irz.jsa /app/irz.jsa
ENV IRZ_OPTS="-XX:SharedArchiveFile=/app/irz.jsa" JAVA_OPTS="-XX:MaxRAMPercentage=65 -XX:+ExitOnOutOfMemoryError"
USER irz
VOLUME /data
EXPOSE 8080
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 CMD ["/app/bin/irz", "health"]
ENTRYPOINT ["/app/bin/irz"]
CMD ["serve"]
