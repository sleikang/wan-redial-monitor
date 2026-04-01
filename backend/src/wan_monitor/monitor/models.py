from dataclasses import dataclass


@dataclass(slots=True)
class CheckResult:
    ok: bool
    reason: str
