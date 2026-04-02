from __future__ import annotations

import asyncio

from wan_monitor.events.store import EventStore


class EventBus:
    def __init__(self, buffer_size: int = 200, store: EventStore | None = None) -> None:
        self.buffer_size = buffer_size
        self.store = store
        self.events: list[dict] = store.recent(buffer_size) if store is not None else []
        self.queue: asyncio.Queue[dict] = asyncio.Queue(maxsize=buffer_size)
        self.subscribers: set[asyncio.Queue[dict]] = set()

    async def publish(self, event: dict) -> None:
        if self.store is not None:
            event = self.store.append(event)
        self.events.append(event)
        self.events = self.events[-self.buffer_size :]
        await self._push(self.queue, event)
        for subscriber in list(self.subscribers):
            await self._push(subscriber, event)

    def resize_buffer(self, buffer_size: int) -> None:
        self.buffer_size = buffer_size
        if self.store is not None:
            self.store.trim_to_limit(buffer_size)
            self.events = self.store.recent(buffer_size)
        else:
            self.events = self.events[-self.buffer_size :]
        self._resize_queue(self.queue)
        for subscriber in list(self.subscribers):
            self._resize_queue(subscriber)

    def snapshot(self) -> list[dict]:
        return list(self.events)

    def subscribe(self) -> asyncio.Queue[dict]:
        queue: asyncio.Queue[dict] = asyncio.Queue(maxsize=self.buffer_size)
        self.subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue[dict]) -> None:
        self.subscribers.discard(queue)

    async def _push(self, queue: asyncio.Queue[dict], event: dict) -> None:
        if queue.full():
            queue.get_nowait()
            queue.task_done()
        await queue.put(event)

    def _resize_queue(self, queue: asyncio.Queue[dict]) -> None:
        setattr(queue, "_maxsize", self.buffer_size)
        while queue.qsize() > self.buffer_size:
            queue.get_nowait()
            queue.task_done()
