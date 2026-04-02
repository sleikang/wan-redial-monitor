from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Callable


def _fingerprint_value(value: object) -> object:
    if isinstance(value, dict):
        return tuple(sorted((key, _fingerprint_value(item)) for key, item in value.items()))
    if isinstance(value, (list, tuple)):
        return tuple(_fingerprint_value(item) for item in value)
    if isinstance(value, set):
        return tuple(sorted(_fingerprint_value(item) for item in value))
    if hasattr(value, "__dict__"):
        return _fingerprint_value(vars(value))
    slots = getattr(type(value), "__slots__", ())
    if isinstance(slots, str):
        slots = (slots,)
    if slots:
        return tuple(
            sorted(
                (
                    slot,
                    _fingerprint_value(getattr(value, slot)),
                )
                for slot in slots
                if slot not in {"__dict__", "__weakref__"} and hasattr(value, slot)
            )
        )
    return value


def diff_wan_ids(current_ids: set[str], next_ids: set[str]) -> tuple[set[str], set[str]]:
    return next_ids - current_ids, current_ids - next_ids


@dataclass(slots=True)
class TrackedTask:
    wan_id: str
    config: object
    config_fingerprint: object
    cancelled: bool = False

    def cancel(self) -> None:
        self.cancelled = True


class MonitorSupervisor:
    def __init__(
        self,
        task_factory: Callable[[object], TrackedTask] | None = None,
    ) -> None:
        self.tasks: dict[str, TrackedTask] = {}
        self._task_factory = task_factory

    async def apply_config(self, configs: Iterable[object]) -> None:
        configs = list(configs)
        next_configs = {
            getattr(config, "id"): (config, _fingerprint_value(config))
            for config in configs
            if getattr(config, "enabled", True)
        }
        current_ids = set(self.tasks.keys())
        next_ids = set(next_configs.keys())
        start_ids, stop_ids = diff_wan_ids(current_ids, next_ids)
        restart_ids = {
            wan_id
            for wan_id in current_ids & next_ids
            if self.tasks[wan_id].config_fingerprint != next_configs[wan_id][1]
        }

        for wan_id in stop_ids | restart_ids:
            task = self.tasks.pop(wan_id)
            cancel = getattr(task, "cancel", None)
            if callable(cancel):
                cancel()

        for wan_id in start_ids | restart_ids:
            self.tasks[wan_id] = self._start_task(next_configs[wan_id][0])

    async def shutdown(self) -> None:
        for task in list(self.tasks.values()):
            task.cancel()
        self.tasks.clear()

    def _start_task(self, config: object) -> TrackedTask:
        if self._task_factory is not None:
            return self._task_factory(config)
        return TrackedTask(
            wan_id=getattr(config, "id"),
            config=config,
            config_fingerprint=_fingerprint_value(config),
        )
