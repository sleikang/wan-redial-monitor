from __future__ import annotations

from collections.abc import Mapping

from sanic import Request, json

from wan_monitor.i18n.translator import detect_locale, translate


def error_response(
    request: Request | Mapping[str, str],
    *,
    status: int,
    code: str,
    **params: object,
):
    headers = request.headers if hasattr(request, "headers") else request
    locale = detect_locale(headers)
    return json({"code": code, "message": translate(code, locale, **params)}, status=status)
