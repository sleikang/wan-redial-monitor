from __future__ import annotations

import asyncio


class EventBus:
    def __init__(self, buffer_size: int = 200) -> None:
        self.buffer_size = buffer_size
        self.events: list[dict] = []
        self.queue: asyncio.Queue[dict] = asyncio.Queue(maxsize=buffer_size)

    async def publish(self, event: dict) -> None:
        self.events.append(event)
        self.events = self.events[-self.buffer_size :]
        if self.queue.full():
            self.queue.get_nowait()
            self.queue.task_done()
        await self.queue.put(event)

    def snapshot(self) -> list[dict]:
        return list(self.events)
