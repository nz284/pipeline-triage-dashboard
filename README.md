# Build Triage Dashboard

Build Triage is a CI/CD investigation dashboard. It takes a developer from a failed pipeline to the exact log line, then keeps the investigation notes and triage status with the build.

## What you can do

- Browse pipeline runs and filter by branch or outcome. Filters and pagination are encoded in the URL.
- Inspect the steps in a build, including their outcomes and durations.
- Search within step logs, navigate the results, and copy a link that opens the relevant page and highlights the exact line.
- Review an AI failure diagnosis with evidence, certainty, and suggested next steps.
- Search archived diagnoses and compare two reports side by side. Save reviewer feedback with each report.
- Resume recently viewed builds and reuse favorite reports and saved filters from My workspace.
- Add investigation notes and move a build through Open, Investigating, and Resolved.

The local workspace includes synthetic build and log data. Running builds are polled every five seconds. The sample running build stays running because the seeded workspace has no live CI provider.

## Run locally

Prerequisite: Docker with the Compose plugin.

```sh
docker compose up --build --wait
```

Open [http://localhost:3100](http://localhost:3100). Compose starts PostgreSQL and MongoDB, runs Django migrations and the demo seed command, and then starts the Next.js app. The first build downloads the base images and dependencies.

Try **Failed → Integration tests time out → Test → Search for `timeout`**. Click line **43** to copy a direct link. Add an investigation note or change the triage status and reload to verify that your change was saved.

```sh
docker compose down
```

The PostgreSQL and MongoDB volumes are retained across restarts. Set `TRIAGE_PORT` to use a different host port. For example, use `TRIAGE_PORT=3101 docker compose up --build --wait` in a POSIX shell or `$env:TRIAGE_PORT = '3101'` before running Compose in PowerShell.

## AI failure analysis

Open **Integration tests time out** and click **Show sample analysis** to try the feature with no external credentials. The sample explanation is labeled and cites line 43 of the dashboard log.

For a real diagnosis, configure the dashboard for one repository and connect it to the separate [CI Failure Analysis Agent](https://github.com/nz284/ci-failure-agent). Django sends the exact repository, run ID, and attempt to the agent. The agent verifies the failure, queues the analysis, gathers redacted evidence, and calls the configured model. The dashboard polls the result and shows its certainty, cited excerpts, and suggested next steps. Refreshing the page keeps the same live analysis. Use a new GitHub attempt for a fresh analysis.

### Run the Java agent alongside the dashboard

1. Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell).
2. Set `CI_AGENT_REPOSITORY` to the repository you want to analyze. Set a GitHub credential with Actions and Contents read access in `CI_AGENT_GITHUB_TOKEN`. Set `CI_AGENT_API_TOKEN` and `CI_AGENT_WEBHOOK_SECRET` to separate random values of at least 32 characters, and set `CI_AGENT_DB_PASSWORD`.
3. Configure a compatible model with `CI_AGENT_MODEL_BASE_URL` (HTTPS, including `/v1`), `CI_AGENT_MODEL_NAME`, and `CI_AGENT_MODEL_API_TOKEN` if the provider requires it. The model must support OpenAI-style tool calls and JSON output.
4. Start the stack. The override builds the Java agent from a pinned commit and gives it a separate PostgreSQL database.

```sh
docker compose -f compose.yaml -f compose.agent.yaml up --build --wait
```

To use an already deployed agent instead, set `CI_AGENT_URL` to its origin, `CI_AGENT_API_TOKEN` to its service token, and `CI_AGENT_REPOSITORY` to its allowed repository. Then start the base Compose stack. Use HTTPS for remote services. Both setups keep the bearer token in Django and limit access to the loopback-bound demo UI. Add application authentication and authorization before exposing the dashboard to other users.

### Import and analyze an actual failure

Replace the run ID and attempt below with a completed, failed or timed-out GitHub Actions attempt in the configured repository. In the deployed-agent setup, omit the two `-f` flags.

```sh
docker compose -f compose.yaml -f compose.agent.yaml exec backend python manage.py import_github_run 123456789 --attempt 1
```

Open the printed `/builds/…` path and click **Analyze failure**. The dashboard imports verified metadata. The agent collects and redacts its own logs and source excerpts, which appear in the result. The build links to the original GitHub attempt for its full logs. A report requires review even when it cites valid evidence.

## Analysis history and reviewer feedback

In a failed build, click **Show sample analysis** or **Analyze failure**. Completed diagnoses are archived automatically. Open **Analysis history** to search titles, repositories, diagnoses, recommendations, and cited evidence. Filter by **Agent reports** or **Samples** to distinguish live and demo results. Open a report to mark it **Helpful** or **Needs correction** and add a note. The demo keeps one editable review per report.

MongoDB stores the diagnosis and its evidence together as a document. An indexed text query supports cross-build search. PostgreSQL continues to own builds, run mappings, and investigation notes. A report is archived once per build, and reloading or resubmitting preserves its saved feedback. The dashboard can read archived results while the agent is unavailable. If MongoDB is unavailable at runtime, new diagnoses can still be displayed and the UI reports when an archive write fails.

The default Compose MongoDB instance is accessible on the internal network. To use an existing deployment, set `TRIAGE_MONGO_URL` and optionally `TRIAGE_MONGO_DATABASE`. Use a separate database for each dashboard deployment and credentials with access to its collection and indexes.

## Frontend investigation workspace

The desktop build detail keeps pipeline steps, logs, and the investigation sidebar in view. Narrow screens have **Logs**, **AI**, and **Notes** controls. The step, search, level, wrap setting, and selected log line are represented in the URL. Opening cited demo evidence loads the original log page and pins the referenced line, even when a level filter would hide it. **Return to search** restores the previous search results.

Log level filters apply to the loaded page. **Wrap lines** makes long output readable in a narrow pane. With the log output focused, press **n** or **p** to move between matches on the current page.

In **Analysis history**, select two reports and click **Compare reports**. The comparison loads both reports in parallel and can show only fields that differ. Copy the comparison URL to retain both report selections and the differences toggle.

**My workspace** keeps recent build positions, favorite reports, and saved filters in the current browser. Save the active filters from Builds or Analysis history and favorite a report from its history row or detail page.

## Architecture

```mermaid
flowchart LR
  Browser["React dashboard"] --> Next["Next.js proxy"]
  Next --> Django["Django REST API"]
  Django --> Postgres["PostgreSQL"]
  Django --> Mongo["MongoDB report archive"]
  Django --> Agent["Java CI agent"]
  Agent --> GitHub["GitHub Actions"]
  Agent --> Model["Model provider"]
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
| GET | `/api/builds/{id}/analysis/` | Read analysis availability, status, or the completed report |
| POST | `/api/builds/{id}/analysis/` | Show the sample diagnosis or enqueue the verified GitHub run attempt |
| GET | `/api/analysis-history/?q=timeout&mode=agent&page=1` | Search and filter archived diagnoses |
| GET | `/api/analysis-history/{id}/` | Read a saved report, cited evidence, and feedback |
| PUT | `/api/analysis-history/{id}/feedback/` | Save or replace the local review with `{"verdict":"needs_review","note":"Verify service readiness."}` |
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

Use `PLAYWRIGHT_BASE_URL` if you changed the host or port. Browser tests exercise filtering, log search, direct links, note persistence, the demo diagnosis, archived search, reviewer feedback, mobile pane switches, keyboard log navigation, report comparison, and local workspace persistence against the Compose stack. Django tests verify the agent request and response mapping with controlled fixtures. Live results require the configured GitHub and model services. The sample workspace has write access for local demonstration. Add authentication and authorization before hosting it for other users.
