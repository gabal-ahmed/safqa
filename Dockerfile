FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src src
RUN mvn -q -B -DskipTests package

FROM eclipse-temurin:17-jre
WORKDIR /app
ENV TZ=Africa/Cairo
COPY --from=build /app/target/*.jar /app/
RUN rm -f /app/*-plain.jar /app/*.original && mv /app/*.jar /app/app.jar
CMD ["sh", "-c", "exec java -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -XX:ReservedCodeCacheSize=64m -XX:MaxMetaspaceSize=160m -Xss512k -Xmx200m -Duser.timezone=Africa/Cairo -Dserver.port=${PORT:-8080} -jar app.jar"]
