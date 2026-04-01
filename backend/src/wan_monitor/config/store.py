from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

from wan_monitor.config.models import AppConfig


class ConfigStore:
    @staticmethod
    def load(path: str | Path) -> AppConfig:
        config_path = Path(path)
        with config_path.open("r", encoding="utf-8") as handle:
            raw_config: Any = yaml.safe_load(handle) or {}
        return AppConfig.from_dict(raw_config)

    @staticmethod
    def save(config: AppConfig, path: str | Path) -> None:
        config_path = Path(path)
        validated_config = AppConfig.from_dict(config.to_dict())
        config_path.parent.mkdir(parents=True, exist_ok=True)
        with config_path.open("w", encoding="utf-8", newline="\n") as handle:
            yaml.safe_dump(validated_config.to_dict(), handle, sort_keys=False)
