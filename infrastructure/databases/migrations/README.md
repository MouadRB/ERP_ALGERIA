# Database migrations

Each service owns its schema and migrates it at startup with Flyway. Hibernate runs
with `ddl-auto: validate`, so a service refuses to start if its tables don't match
its entities.

| Service     | Migrations                                     | Schemas                                                                 |
|-------------|------------------------------------------------|-------------------------------------------------------------------------|
| engine-a    | `engine-a/src/main/resources/db/migration`     | catalog_schema, inventory_schema, oms_schema, pim_schema, shared_schema |
| mdm-service | `mdm-service/src/main/resources/db/migration`  | mdm_schema                                                              |
| engine-b    | not written yet (`cluster-b/` placeholders)    | crm, finance, procurement, reconciliation, returns                      |

Rules:
- Never edit a migration that has run anywhere. Add `V2__short_description.sql`, `V3__...`.
- Change the entity and the migration in the same commit.
- Keycloak keeps its own tables in the `public` schema of the same database.
