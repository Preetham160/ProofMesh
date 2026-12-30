"""A stand-in for Produck that answers with the reply shapes observed from the real one."""

import json

from app.integrations.produck import read_reply

PUBLIC = "93.184.216.34"


def resolve_public(host: str, port: int) -> list[str]:
    return [PUBLIC]


def ran(tool: str, data: dict) -> list[str]:
    return [f"Produck ran {tool} of an app on Produck's Instant account.", json.dumps(data)]


class FakeProduck:
    """`replies[tool]` is a list used in order; the last one repeats."""

    installed = True

    def __init__(self, **replies):
        self.replies = {tool: list(queue) for tool, queue in replies.items()}
        self.calls: list[tuple[str, dict]] = []

    def __call__(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return None

    def run(self, tool: str, arguments: dict) -> dict:
        self.calls.append((tool, arguments))
        queue = self.replies.get(tool) or [["No app tool has that name."]]
        reply = queue.pop(0) if len(queue) > 1 else queue[0]
        if isinstance(reply, Exception):
            raise reply
        return read_reply(tool, reply, False)

    def tools_called(self) -> list[str]:
        return [tool for tool, _ in self.calls]
