"""Calls tools the way an agent does, and reads the JSON each one answers with."""

import asyncio
import json
from dataclasses import dataclass

from mcp import Client


@dataclass
class Reply:
    is_error: bool
    text: str

    @property
    def data(self) -> dict:
        return json.loads(self.text)


def ask(server, *calls: tuple[str, dict]) -> list[Reply]:
    async def run():
        async with Client(server) as agent:
            replies = []
            for name, arguments in calls:
                result = await agent.call_tool(name, arguments)
                replies.append(Reply(bool(result.is_error), result.content[0].text))
            return replies

    return asyncio.run(run())
