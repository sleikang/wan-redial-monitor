from dataclasses import dataclass, field

from wan_monitor.i18n.translator import translate


@dataclass(slots=True)
class CheckResult:
    ok: bool
    reason: str
    reason_code: str | None = None
    reason_params: dict[str, object] = field(default_factory=dict)
    interface_name: str | None = None
    device_name: str | None = None
    runtime_interface_name: str | None = None
    command: list[str] | None = None

    @classmethod
    def from_code(cls, ok: bool, code: str, **params: object) -> "CheckResult":
        return cls(
            ok=ok,
            reason=translate(code, "en-US", **params),
            reason_code=code,
            reason_params=params,
        )

    def translated_reason(self, locale: str) -> str:
        if self.reason_code is None:
            return self.reason
        return translate(self.reason_code, locale, **self.reason_params)
