import json
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID

from django.conf import settings


MAX_RESPONSE_BYTES = 256 * 1024
AGENT_STATUSES = {"PENDING", "RUNNING", "COMPLETED", "FAILED"}


class ProviderError(Exception):
    pass


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request_object(url, token, payload=None):
    headers = {"Accept": "application/json", "User-Agent": "build-triage-dashboard"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = None
    if payload is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(payload).encode("utf-8")
    try:
        request = Request(url, data=body, headers=headers)
        with build_opener(NoRedirects()).open(request, timeout=5) as response:
            data = response.read(MAX_RESPONSE_BYTES + 1)
    except HTTPError as error:
        error.close()
        raise ProviderError(f"The upstream service returned HTTP {error.code}.") from None
    except (URLError, OSError, ValueError):
        raise ProviderError("The upstream service is unavailable.") from None
    if len(data) > MAX_RESPONSE_BYTES:
        raise ProviderError("The upstream response exceeded the size limit.")
    try:
        result = json.loads(data)
    except (ValueError, RecursionError):
        raise ProviderError("The upstream response was invalid.") from None
    if not isinstance(result, dict):
        raise ProviderError("The upstream response was invalid.")
    return result


def configured_agent_origin():
    if not settings.CI_AGENT_URL or len(settings.CI_AGENT_API_TOKEN) < 32:
        return None
    try:
        origin = urlsplit(settings.CI_AGENT_URL)
        if origin.port == 0:
            return None
    except ValueError:
        return None
    if not origin.hostname or origin.username is not None or origin.password is not None:
        return None
    if origin.query or origin.fragment or origin.path:
        return None
    if origin.scheme == "https" or (
        origin.scheme == "http" and origin.hostname in {"agent", "localhost", "127.0.0.1", "host.docker.internal"}
    ):
        return origin.geturl()
    return None


def request_analysis(origin, run, submit=False):
    url = f"{origin}/api/analyses"
    expected = {"repository": run.repository, "runId": run.run_id, "runAttempt": run.run_attempt}
    if not submit:
        url += f"/{run.analysis_id}"
    data = request_object(url, settings.CI_AGENT_API_TOKEN, expected if submit else None)
    try:
        analysis_id = UUID(data.get("id", ""))
    except (AttributeError, ValueError, TypeError):
        raise ProviderError("The agent returned an invalid analysis ID.") from None
    if (not submit and analysis_id != run.analysis_id) or any(data.get(key) != value for key, value in expected.items()):
        raise ProviderError("The agent response did not match this GitHub run attempt.")
    status = data.get("status")
    if not isinstance(status, str) or status not in AGENT_STATUSES:
        raise ProviderError("The agent returned an invalid analysis status.")
    report = data.get("report")
    if status == "COMPLETED":
        if not valid_report(report):
            raise ProviderError("The agent returned an invalid diagnosis.")
    else:
        report = None
    evidence = data.get("evidence")
    evidence = [item for item in evidence if valid_evidence(item)] if isinstance(evidence, list) else []
    error_code = data.get("errorCode")
    return analysis_id, {
        "mode": "agent",
        "status": status,
        "report": report,
        "evidence": evidence,
        "error_code": error_code if isinstance(error_code, str) else None,
    }


def valid_report(report):
    return (
        isinstance(report, dict)
        and all(isinstance(report.get(key), str) for key in ("category", "summary", "certainty"))
        and all(isinstance(report.get(key), list) and all(isinstance(item, str) for item in report[key])
                for key in ("evidenceIds", "recommendations"))
    )


def valid_evidence(item):
    return isinstance(item, dict) and all(isinstance(item.get(key), str) for key in ("id", "location", "kind"))


def github_attempt(repository, run_id, attempt):
    if not re.fullmatch(r"[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+", repository) or len(repository) > 100:
        raise ProviderError("Set CI_AGENT_REPOSITORY to the agent's allowed owner/repository.")
    if not 0 < run_id < 2**63 or not 0 < attempt < 2**31:
        raise ProviderError("Run ID and attempt must be positive GitHub identifiers.")
    url = f"https://api.github.com/repos/{repository}/actions/runs/{run_id}/attempts/{attempt}"
    data = request_object(url, settings.CI_AGENT_GITHUB_TOKEN)
    repo = data.get("repository")
    name = repo.get("full_name") if isinstance(repo, dict) else None
    if not isinstance(name, str) or name.lower() != repository.lower():
        raise ProviderError("GitHub returned a different repository.")
    if data.get("id") != run_id or data.get("run_attempt") != attempt:
        raise ProviderError("GitHub returned a different run attempt.")
    if data.get("status") != "completed" or data.get("conclusion") not in ("failure", "timed_out"):
        raise ProviderError("Import a completed GitHub Actions attempt that failed or timed out.")
    return data
