FROM maven:3.9-eclipse-temurin-21 AS builder
WORKDIR /src
COPY pom.xml .
COPY src src
COPY dist dist
RUN mvn -B package
FROM eclipse-temurin:21-jre
COPY --from=builder /src/target/resolveit-1.0.0.jar /app.jar
ENTRYPOINT ["java","-jar","/app.jar"]
