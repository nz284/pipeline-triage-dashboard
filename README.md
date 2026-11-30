# Build Triage Dashboard

Build Triage is a CI/CD investigation dashboard. It takes a developer from a failed pipeline to the exact log line, then keeps the investigation notes and triage status with the build.

## What you can do

- Browse pipeline runs and filter by branch or outcome. Filters and pagination are encoded in the URL.
- Inspect the steps in a build, including their outcomes and durations.
- Search within step logs, navigate the results, and copy a link that opens the relevant page and highlights the exact line.
- Add investigation notes and move a build through Open, Investigating, and Resolved.

The local workspace includes synthetic build and log data. Running builds are polled every five seconds. The sample running build stays running because the seeded workspace has no live CI provider.

## Run locally

Prerequisite: Docker with the Compose plugin.

```sh
docker compose up --build --wait
```

Open [http://localhost:3100](http://localhost:3100). Compose starts PostgreSQL, runs Django migrations and the demo seed command, and then starts the Next.js app. The first build downloads the base images and dependencies.

Try **Failed → Integration tests time out → Test → Search for `timeout`**. Click line **43** to copy a direct link. Add an investigation note or change the triage status and reload to verify that your change was saved.

```sh
docker compose down
```

The PostgreSQL volume is retained across restarts. Set `TRIAGE_PORT` to use a different host port. For example, use `TRIAGE_PORT=3101 docker compose up --build --wait` in a POSIX shell or `$env:TRIAGE_PORT = '3101'` before running Compose in PowerShell.

## Architecture

```mermaid
flowchart LR
  Browser["React dashboard"] --> Next["Next.js proxy"]
  Next --> Django["Django REST API"]
  Django --> Postgres["PostgreSQL"]
```

The app uses Next.js, React, TypeScript, Tailwind CSS, and TanStack Query on Node.js. The Next.js server forwards same-origin API requests to Python Django and Django REST Framework. PostgreSQL stores builds, steps, numbered log lines, and notes. The database and API containers are on the internal Compose network, and the web port is bound to loopback by default.

Build results and triage status are separate fields. Build outcomes describe what happened in CI. Triage status tracks what the investigator has done about it. Log line numbers are unique per step, so the same link can still locate the original line when a search or pagination changes the view. Seed imports preserve existing notes and status changes.

## API

Requests can be made through the web application's `/api/` path. The list endpoints return `items`, `total`, `page`, and `page_size`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/overview/` | Status totals and available branches |
| GET | `/api/builds/?status=failed&branch=main&page=1` | Filtered build history, with optional `q` search |
| GET | `/api/builds/{id}/` | Build metadata and ordered steps |
| GET | `/api/builds/{id}/steps/{step_id}/logs/?q=timeout` | Case-insensitive search within one step, with optional `page` or `line` |
| PATCH | `/api/builds/{id}/` | Update triage status with `{"triage_status":"investigating"}` |
| GET | `/api/builds/{id}/notes/?page=1` | List investigation notes |
| POST | `/api/builds/{id}/notes/` | Save a note with `{"body":"Investigate database startup time."}` |

## Verify

With the Compose stack up:

```sh
docker compose exec -T backend python manage.py makemigrations --check --dry-run
docker compose exec -T backend python manage.py test

cd frontend
npm install
npx playwright install chromium
npm run test:e2e
```

Use `PLAYWRIGHT_BASE_URL` if you changed the host or port. The browser test exercises filtering, log search, direct links, and note persistence against the Compose stack. The sample workspace has write access for local demonstration. Add authentication and authorization before hosting it for other users.
