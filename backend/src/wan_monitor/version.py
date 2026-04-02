from __future__ import annotations

import os
from importlib.metadata import PackageNotFoundError, version

PACKAGE_NAME = "wan-redial-monitor"


def resolve_version() -> str:
    configured_version = os.getenv("WAN_MONITOR_VERSION")
    if configured_version and configured_version.strip():
        return configured_version.strip()

    try:
        return version(PACKAGE_NAME)
    except PackageNotFoundError:
        return "dev"


APP_VERSION = resolve_version()
