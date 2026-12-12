FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY *.csproj ./
RUN dotnet restore

COPY . ./
RUN dotnet publish -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app

COPY --from=build /app/publish .

# The aspnet image ships an unprivileged "app" user.
USER $APP_UID
EXPOSE 8080
# The assembly is named after engine-b.csproj (no <AssemblyName> override).
ENTRYPOINT ["dotnet", "engine-b.dll"]