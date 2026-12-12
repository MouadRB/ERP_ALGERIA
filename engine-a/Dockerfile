FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app

COPY pom.xml .
COPY src ./src

RUN mvn clean package -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app

COPY --from=build /app/target/*.jar app.jar

# The jar defaults to its Compose host port for local runs; containers use 8080.
ENV SERVER_PORT=8080
# Run as an unprivileged user, not root.
RUN groupadd --system app && useradd --system --gid app --no-create-home app
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]