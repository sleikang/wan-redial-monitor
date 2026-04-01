import json

from wan_monitor.api.responses import error_response
from wan_monitor.i18n.translator import detect_locale, translate


def test_detect_locale_prefers_explicit_header():
    headers = {"x-locale": "zh-CN", "accept-language": "en-US,en;q=0.8"}
    assert detect_locale(headers) == "zh-CN"


def test_translate_falls_back_to_english():
    assert translate("wan.not_found", "fr-FR") == "WAN configuration was not found."


def test_error_response_uses_localized_message_and_error_code():
    class Request:
        headers = {"X-Locale": "zh-CN"}

    response = error_response(Request(), status=404, code="wan.not_found")

    assert response.status == 404
    assert json.loads(response.body) == {"code": "wan.not_found", "message": "\u672a\u627e\u5230 WAN \u914d\u7f6e\u3002"}
