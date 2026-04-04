from __future__ import annotations

from pathlib import Path
from typing import Any

import yaml

from wan_monitor.config.models import (
    AppConfig,
    ConfigValidationError,
    SystemConnectionConfig,
    ToolingConfig,
    default_app_config_payload,
    normalize_app_config_for_runtime,
    default_system_connection_payload,
    default_tooling_payload,
)


def _normalize_mapping(value: Any, default: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(value, dict):
        value = {}

    normalized: dict[str, Any] = {}
    for key, default_value in default.items():
        current_value = value.get(key)
        if isinstance(default_value, dict):
            normalized[key] = _normalize_mapping(current_value, default_value)
            continue
        normalized[key] = default_value if current_value is None else current_value

    for key, current_value in value.items():
        if key not in normalized:
            normalized[key] = current_value

    return normalized


def normalize_config_payload(raw_config: Any) -> dict[str, Any]:
    default_payload = default_app_config_payload()
    if not isinstance(raw_config, dict):
        raw_config = {}

    normalized = dict(raw_config)
    normalized["global"] = _normalize_mapping(raw_config.get("global"), default_payload["global"])
    if normalized["global"].get("theme_mode") not in {"auto", "light", "dark"}:
        normalized["global"]["theme_mode"] = default_payload["global"]["theme_mode"]
    try:
        SystemConnectionConfig.from_dict(normalized["global"].get("system_connection"))
    except ConfigValidationError:
        normalized["global"]["system_connection"] = default_system_connection_payload()
    try:
        ToolingConfig.from_dict(normalized["global"].get("tooling"))
    except ConfigValidationError:
        normalized["global"]["tooling"] = default_tooling_payload()
    normalized["wans"] = raw_config.get("wans") if isinstance(raw_config.get("wans"), list) else []
    return normalized


class ConfigStore:
    @staticmethod
    def load(path: str | Path) -> AppConfig:
        config_path = Path(path)
        with config_path.open("r", encoding="utf-8") as handle:
            raw_config: Any = yaml.safe_load(handle) or {}
        normalized_payload = normalize_config_payload(raw_config)
        config = normalize_app_config_for_runtime(AppConfig.from_dict(normalized_payload))
        if raw_config != config.to_dict():
            ConfigStore.save(config, config_path)
        return config

    @staticmethod
    def save(config: AppConfig, path: str | Path) -> None:
        config_path = Path(path)
        validated_config = normalize_app_config_for_runtime(AppConfig.from_dict(config.to_dict()))
        config_path.parent.mkdir(parents=True, exist_ok=True)
        with config_path.open("w", encoding="utf-8", newline="\n") as handle:
            yaml.safe_dump(validated_config.to_dict(), handle, sort_keys=False)
