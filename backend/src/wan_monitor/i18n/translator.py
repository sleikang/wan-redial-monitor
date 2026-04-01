from __future__ import annotations

from collections.abc import Mapping

from wan_monitor.i18n.messages.en_US import MESSAGES as EN_US_MESSAGES
from wan_monitor.i18n.messages.zh_CN import MESSAGES as ZH_CN_MESSAGES

SUPPORTED_MESSAGES = {
    "en-US": EN_US_MESSAGES,
    "zh-CN": ZH_CN_MESSAGES,
}


def detect_locale(headers: Mapping[str, str] | None) -> str:
    normalized_headers = _normalize_headers(headers)

    explicit_locale = normalized_headers.get("x-locale")
    if explicit_locale:
        locale = _normalize_locale(explicit_locale)
        if locale in SUPPORTED_MESSAGES:
            return locale

    accept_language = normalized_headers.get("accept-language", "")
    if accept_language:
        for token in accept_language.split(","):
            locale = _normalize_locale(token.split(";", 1)[0])
            if locale in SUPPORTED_MESSAGES:
                return locale

    return "en-US"


def translate(code: str, locale: str, **params: object) -> str:
    messages = SUPPORTED_MESSAGES.get(_normalize_locale(locale), EN_US_MESSAGES)
    template = messages.get(code, EN_US_MESSAGES.get(code, code))
    return template.format(**params)


def _normalize_headers(headers: Mapping[str, str] | None) -> dict[str, str]:
    if headers is None:
        return {}
    return {key.lower(): value for key, value in headers.items()}


def _normalize_locale(locale: str) -> str:
    lowered = locale.strip().replace("_", "-").lower()
    if lowered.startswith("zh"):
        return "zh-CN"
    if lowered.startswith("en"):
        return "en-US"
    return locale
