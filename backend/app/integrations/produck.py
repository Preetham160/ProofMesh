"""A client for the local Produck MCP server.

Produck reports failures with `isError: false` and plain text. So a call succeeded only if
the first text part starts "Produck ran <TOOL> " and the next one parses as a JSON object.
Everything else is a failure, including shapes never seen before.
"""

import functools
import json
import shutil
from pathlib import Path

from anyio.from_thread import start_blocking_portal
from mcp import Client, StdioServerParameters
from mcp.shared.exceptions import ConnectionClosedError, RequestTimeoutError

DEFAULT_COMMAND = str(Path.home() / ".produck" / "bin" / "produck")
CALL_TIMEOUT_SECONDS = 25.0
RESULT_LIMIT_CHARS = 50_000  # Produck cuts longer results, leaving invalid JSON
DETAIL_CHARS = 200

# A second try at the same provider can help with these, and only these.
TRANSIENT = frozenset({"timeout", "unavailable", "rate_limited", "provider_error"})


class ServiceError(Exception):
    def __init__(self, kind: str, message: str):
        super().__init__(message)
        self.kind = kind
        self.message = " ".join(message.split())[:DETAIL_CHARS]

    @property
    def transient(self) -> bool:
        return self.kind in TRANSIENT


def classify_failure(text: str) -> str:
    """Names a failure from Produck's plain-text reply or a provider's error message."""
    lowered = text.lower()
    for kind, needles in (
        ("connect_required", ("isn't connected", "needs sign-in", "needs_sign_in")),
        ("bad_request", ("invalid request data",)),
        ("unknown_tool", ("no app tool has that name",)),
        ("rate_limited", ("rate limit", "too many requests", "429")),
        ("quota_exhausted", ("quota", "insufficient credit", "out of credits", "limit reached")),
        ("auth_required", ("link this computer", "not linked", "unauthorized", "401")),
        ("timeout", ("timed out", "timeout")),
    ):
        if any(needle in lowered for needle in needles):
            return kind
    return "provider_error"


def read_reply(tool: str, texts: list[str], is_error: bool) -> dict:
    """The provider's JSON, or a ServiceError saying why there is none."""
    joined = "\n".join(texts)
    if is_error or not joined.startswith(f"Produck ran {tool} "):
        raise ServiceError(classify_failure(joined), joined or "Empty reply.")
    _, _, body = joined.partition("\n")
    try:
        data = json.loads(body)
    except ValueError as error:
        if len(joined) >= RESULT_LIMIT_CHARS * 0.98:
            raise ServiceError("truncated", "The result was longer than Produck returns.") from error
        raise ServiceError("invalid_response", "The reply was not valid JSON.") from error
    if not isinstance(data, dict):
        raise ServiceError("invalid_response", "The reply was not a JSON object.")
    if data.get("success") is False:
        message = str(data.get("error") or data.get("message") or "The provider reported failure.")
        raise ServiceError(classify_failure(message), message)
    return data


class Produck:
    """One `produck mcp` process, started on first use and closed with the `with` block."""

    def __init__(self, command: str = DEFAULT_COMMAND, timeout: float = CALL_TIMEOUT_SECONDS):
        self.command = command
        self.timeout = timeout
        self._portal_context = None
        self._portal = None
        self._client_context = None
        self._client = None

    def __enter__(self) -> "Produck":
        return self

    def __exit__(self, *_) -> None:
        self.close()

    @property
    def installed(self) -> bool:
        return shutil.which(self.command) is not None

    def run(self, tool: str, arguments: dict) -> dict:
        texts, is_error = self.call("produck_run_app_tool", {"tool": tool, "arguments": arguments})
        return read_reply(tool, texts, is_error)

    def call(self, name: str, arguments: dict) -> tuple[list[str], bool]:
        client = self._connect()
        request = functools.partial(
            client.call_tool, name, arguments, read_timeout_seconds=self.timeout
        )
        try:
            result = self._portal.call(request)
        except RequestTimeoutError as error:
            self.close()  # a late reply must not be read as the answer to the next call
            raise ServiceError("timeout", f"No answer within {self.timeout:.0f}s.") from error
        except ConnectionClosedError as error:
            self.close()
            raise ServiceError("unavailable", "The Produck process closed.") from error
        except Exception as error:
            self.close()
            raise ServiceError("unavailable", f"{type(error).__name__}: {error}") from error
        return [part.text for part in result.content if part.type == "text"], bool(result.is_error)

    def close(self) -> None:
        for context in (self._client_context, self._portal_context):
            if context is not None:
                try:
                    context.__exit__(None, None, None)
                except Exception:  # noqa: BLE001, S110 - the process may already be gone
                    pass
        self._client = self._client_context = self._portal = self._portal_context = None

    def _connect(self):
        if self._client is not None:
            return self._client
        if not self.installed:
            raise ServiceError("unavailable", "Produck is not installed on this machine.")
        try:
            self._portal_context = start_blocking_portal()
            self._portal = self._portal_context.__enter__()
            server = StdioServerParameters(command=self.command, args=["mcp"])
            self._client_context = self._portal.wrap_async_context_manager(
                Client(server, read_timeout_seconds=self.timeout)
            )
            self._client = self._client_context.__enter__()
        except Exception as error:
            self._client_context = None
            self.close()
            raise ServiceError("unavailable", f"Produck did not start: {error}") from error
        return self._client
