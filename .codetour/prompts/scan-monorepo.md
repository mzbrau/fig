# CodeTour · Monorepo scan

> Maps the applications and infrastructure of a repository into `.codetour/monorepo.json`, then scans the applications the user picks.
> Schema: the Monorepo section of `_schema.md`.

---

## Step 1: Find the components

Look for these sources, in this order:

1. **Docker Compose**: `compose.yaml`, `docker-compose.yml`, and override files such as `compose.override.yaml` or `docker-compose.*.yml`. Follow `include` and `extends`.
2. **Aspire AppHost**: a project using `Aspire.AppHost.Sdk` or `Aspire.Hosting`, usually `*.AppHost/Program.cs` or `AppHost.cs`. Also accept an Aspire manifest JSON if one is checked in.
3. **Workspace layout**: `apps/*`, `services/*`, `packages/*`, workspace files, Dockerfiles, and deploy manifests.

Include **every** service or resource that Compose or Aspire references:

| Source | `kind` |
| --- | --- |
| A frontend or user-facing app built from this repository | `app` |
| An API, worker, or job built from this repository | `service` |
| Postgres, MySQL, SQL Server, MongoDB, Cosmos DB | `database` |
| Redis, Valkey, Memcached | `cache` |
| RabbitMQ, Kafka, Service Bus, SQS, NATS | `queue` |
| Blob storage, MinIO, S3 | `storage` |
| A third-party API or a connection string to something outside | `external` |
| Anything else, such as a mail catcher or a proxy | `other` |

- For `app` and `service`, set `path` to the folder that holds its code. Use the Compose `build` context or the Aspire `AddProject<...>` target. If the build context is the repository root, use the application's own folder instead.
- For containers, set `image` when one is given.
- Set `refs` to the lines in the Compose file or AppHost that define the component.
- Aspire: an `AddDatabase` on a server can be folded into that server's component unless the databases are clearly separate systems. Skip parameters and secrets.
- Shared libraries are not components unless Compose or Aspire runs them.
- If one application appears in several Compose files, write it once.

## Step 2: Find the relations

- Compose: `depends_on`, `links`, and environment variables that name another service's host.
- Aspire: `WithReference`, `WaitFor`, and `ReferenceRelationship`.
- Code: HTTP clients, database connections, and message producers and consumers in each application.

Choose the most specific `kind`. Use `depends_on` only when you cannot tell what the connection does. `from` is the component that acts. Give each relation a short `note` that says why.

## Step 3: Write and validate

Write `.codetour/monorepo.json` and run:

```bash
node .codetour/scripts/validate-monorepo.mjs
```

## Step 4: Scan applications

List the `app` and `service` components that have no graph yet and ask the user which ones to scan now. The rest stay "Not mapped yet" and can be scanned later.

For each chosen application, run `.codetour/prompts/scan.md` as if that application's folder were the project root:

- Skip the monorepo check in `scan.md`.
- Read only code under `<path>`.
- Wherever a prompt says `.codetour/features.json`, use `<path>/.codetour/features.json`.
- Write refs relative to `<path>`, for example `src/main.ts` rather than `apps/web/src/main.ts`.
- Keep using the prompts and scripts in the root `.codetour/`.
- Set `manifest.repo` to the component's name.
- Validate with `node .codetour/scripts/validate-features.mjs <path>/.codetour/features.json`.
- Add the tour and quiz for that application as `scan.md` describes.

Finish by running `node .codetour/scripts/validate-monorepo.mjs` again.
