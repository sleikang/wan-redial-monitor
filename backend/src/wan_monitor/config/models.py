from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any, TypeAlias


class ConfigValidationError(ValueError):
    pass


class IpRegexMode(StrEnum):
    ALLOW = "allow"
    DENY = "deny"


class RecoveryType(StrEnum):
    REDIAL = "redial"
    RESTART_INTERFACE = "restart_interface"
    CUSTOM_COMMAND = "custom_command"
    REBOOT_DEVICE = "reboot_device"


class CheckMode(StrEnum):
    ALL = "all"
    ANY = "any"


class SystemConnectionMode(StrEnum):
    HOST = "host"
    SSH = "ssh"


class SshAuthType(StrEnum):
    PASSWORD = "password"
    KEY = "key"


class InterfaceDiscoveryTool(StrEnum):
    UBUS = "ubus"
    IP = "ip"


class PingTool(StrEnum):
    PING = "ping"


class HttpTool(StrEnum):
    CURL = "curl"


class RecoveryTool(StrEnum):
    UBUS = "ubus"
    IFUP = "ifup"
    IFDOWN_IFUP = "ifdown_ifup"


class LocaleMode(StrEnum):
    AUTO = "auto"
    ZH_CN = "zh-CN"
    EN_US = "en-US"


class ThemeMode(StrEnum):
    AUTO = "auto"
    LIGHT = "light"
    DARK = "dark"


def default_ssh_connection_payload() -> dict[str, Any]:
    return {
        "host": "",
        "port": 22,
        "username": "",
        "auth_type": "password",
        "password": None,
        "private_key": None,
        "passphrase": None,
    }


def default_system_connection_payload() -> dict[str, Any]:
    return {
        "mode": "host",
        "ssh": default_ssh_connection_payload(),
    }


def default_tooling_payload() -> dict[str, Any]:
    return {
        "interface_discovery": "ubus",
        "ping": "ping",
        "http": "curl",
        "restart_interface": "ubus",
        "redial": "ifup",
    }


def default_global_settings_payload() -> dict[str, Any]:
    return {
        "event_buffer_size": 200,
        "command_timeout_seconds": 20,
        "default_cooldown_seconds": 60,
        "locale_mode": "auto",
        "theme_mode": "auto",
        "system_connection": default_system_connection_payload(),
        "tooling": default_tooling_payload(),
    }


def default_app_config_payload() -> dict[str, Any]:
    return {
        "global": default_global_settings_payload(),
        "wans": [],
    }


def _require_mapping(value: Any, section: str) -> dict[str, Any]:
    if not isinstance(value, dict):
        raise ConfigValidationError(f"{section} must be a mapping")
    return value


def _require_str(value: Any, field_name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ConfigValidationError(f"{field_name} must be a non-empty string")
    return value


def _require_bool(value: Any, field_name: str) -> bool:
    if not isinstance(value, bool):
        raise ConfigValidationError(f"{field_name} must be a boolean")
    return value


def _require_int(value: Any, field_name: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise ConfigValidationError(f"{field_name} must be an integer")
    return value


def _require_positive_int(value: Any, field_name: str) -> int:
    integer = _require_int(value, field_name)
    if integer <= 0:
        raise ConfigValidationError(f"{field_name} must be greater than 0")
    return integer


def _require_non_negative_int(value: Any, field_name: str) -> int:
    integer = _require_int(value, field_name)
    if integer < 0:
        raise ConfigValidationError(f"{field_name} must be greater than or equal to 0")
    return integer


def _require_list(value: Any, field_name: str) -> list[Any]:
    if not isinstance(value, list):
        raise ConfigValidationError(f"{field_name} must be a list")
    return value


def _require_enum(value: Any, field_name: str, enum_cls: type[StrEnum]) -> StrEnum:
    raw_value = _require_str(value, field_name)
    try:
        return enum_cls(raw_value)
    except ValueError as exc:
        allowed = ", ".join(member.value for member in enum_cls)
        raise ConfigValidationError(f"{field_name} must be one of: {allowed}") from exc


@dataclass(frozen=True, slots=True)
class SshConnectionConfig:
    host: str
    port: int
    username: str
    auth_type: SshAuthType
    password: str | None = None
    private_key: str | None = None
    passphrase: str | None = None

    @classmethod
    def default(cls) -> "SshConnectionConfig":
        return cls(
            host="",
            port=22,
            username="",
            auth_type=SshAuthType.PASSWORD,
            password=None,
            private_key=None,
            passphrase=None,
        )

    @classmethod
    def from_dict(
        cls,
        data: Any,
        *,
        require_identity_fields: bool = True,
        require_auth_validation: bool = True,
    ) -> "SshConnectionConfig":
        mapping = _require_mapping(data, "global.system_connection.ssh")
        auth_type = _require_enum(
            mapping.get("auth_type", "password"),
            "global.system_connection.ssh.auth_type",
            SshAuthType,
        )
        password = mapping.get("password")
        private_key = mapping.get("private_key")
        passphrase = mapping.get("passphrase")

        if password is not None:
            password = _require_str(password, "global.system_connection.ssh.password")
        if private_key is not None:
            private_key = _require_str(private_key, "global.system_connection.ssh.private_key")
        if passphrase is not None:
            passphrase = _require_str(passphrase, "global.system_connection.ssh.passphrase")

        if require_auth_validation and auth_type is SshAuthType.PASSWORD:
            if password is None:
                raise ConfigValidationError(
                    "global.system_connection.ssh.password is required for password auth"
                )
            if private_key is not None:
                raise ConfigValidationError(
                    "global.system_connection.ssh.private_key is not valid for password auth"
                )
            if passphrase is not None:
                raise ConfigValidationError(
                    "global.system_connection.ssh.passphrase is only valid for key auth"
                )
        elif require_auth_validation:
            if private_key is None:
                raise ConfigValidationError(
                    "global.system_connection.ssh.private_key is required for key auth"
                )
            if password is not None:
                raise ConfigValidationError(
                    "global.system_connection.ssh.password is not valid for key auth"
                )

        host = mapping.get("host", "")
        username = mapping.get("username", "")
        if require_identity_fields:
            host = _require_str(host, "global.system_connection.ssh.host")
            username = _require_str(username, "global.system_connection.ssh.username")
        else:
            if host is None:
                host = ""
            if username is None:
                username = ""
            if not isinstance(host, str):
                raise ConfigValidationError("global.system_connection.ssh.host must be a string")
            if not isinstance(username, str):
                raise ConfigValidationError("global.system_connection.ssh.username must be a string")

        return cls(
            host=host,
            port=_require_positive_int(mapping.get("port", 22), "global.system_connection.ssh.port"),
            username=username,
            auth_type=auth_type,
            password=password,
            private_key=private_key,
            passphrase=passphrase,
        )

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "host": self.host,
            "port": self.port,
            "username": self.username,
            "auth_type": self.auth_type.value,
        }
        if self.password is not None:
            payload["password"] = self.password
        if self.private_key is not None:
            payload["private_key"] = self.private_key
        if self.passphrase is not None:
            payload["passphrase"] = self.passphrase
        return payload


@dataclass(frozen=True, slots=True)
class SystemConnectionConfig:
    mode: SystemConnectionMode = SystemConnectionMode.HOST
    ssh: SshConnectionConfig | None = field(default_factory=SshConnectionConfig.default)

    @classmethod
    def from_dict(cls, data: Any) -> "SystemConnectionConfig":
        mapping = _require_mapping(data, "global.system_connection")
        mode = _require_enum(
            mapping.get("mode", "host"),
            "global.system_connection.mode",
            SystemConnectionMode,
        )
        ssh_config = mapping.get("ssh")
        if mode is SystemConnectionMode.SSH:
            if ssh_config is None:
                raise ConfigValidationError(
                    "global.system_connection.ssh is required when mode is ssh"
                )
            return cls(mode=mode, ssh=SshConnectionConfig.from_dict(ssh_config))
        if ssh_config is None:
            return cls(mode=mode, ssh=SshConnectionConfig.default())
        return cls(
            mode=mode,
            ssh=SshConnectionConfig.from_dict(
                ssh_config,
                require_identity_fields=False,
                require_auth_validation=False,
            ),
        )

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {"mode": self.mode.value}
        if self.ssh is not None:
            payload["ssh"] = self.ssh.to_dict()
        return payload


@dataclass(frozen=True, slots=True)
class ToolingConfig:
    interface_discovery: InterfaceDiscoveryTool = InterfaceDiscoveryTool.UBUS
    ping: PingTool = PingTool.PING
    http: HttpTool = HttpTool.CURL
    restart_interface: RecoveryTool = RecoveryTool.UBUS
    redial: RecoveryTool = RecoveryTool.IFUP

    @classmethod
    def from_dict(
        cls,
        data: Any,
        *,
        connection_mode: SystemConnectionMode = SystemConnectionMode.HOST,
    ) -> "ToolingConfig":
        mapping = _require_mapping(data, "global.tooling")
        restart_interface = _require_enum(
            mapping.get("restart_interface", "ubus"),
            "global.tooling.restart_interface",
            RecoveryTool,
        )
        redial = _require_enum(
            mapping.get("redial", "ifup"),
            "global.tooling.redial",
            RecoveryTool,
        )
        return cls(
            interface_discovery=_require_enum(
                mapping.get("interface_discovery", "ubus"),
                "global.tooling.interface_discovery",
                InterfaceDiscoveryTool,
            ),
            ping=_require_enum(
                mapping.get("ping", "ping"),
                "global.tooling.ping",
                PingTool,
            ),
            http=_require_enum(
                mapping.get("http", "curl"),
                "global.tooling.http",
                HttpTool,
            ),
            restart_interface=restart_interface,
            redial=redial,
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "interface_discovery": self.interface_discovery.value,
            "ping": self.ping.value,
            "http": self.http.value,
            "restart_interface": self.restart_interface.value,
            "redial": self.redial.value,
        }


@dataclass(frozen=True, slots=True)
class GlobalSettings:
    event_buffer_size: int = 200
    command_timeout_seconds: int = 20
    default_cooldown_seconds: int = 60
    locale_mode: str = "auto"
    theme_mode: str = "auto"
    system_connection: SystemConnectionConfig = field(default_factory=SystemConnectionConfig)
    tooling: ToolingConfig = field(default_factory=ToolingConfig)

    @classmethod
    def from_dict(cls, data: Any) -> "GlobalSettings":
        mapping = _require_mapping(data, "global")
        system_connection = SystemConnectionConfig.from_dict(
            mapping.get("system_connection", {})
        )
        return cls(
            event_buffer_size=_require_positive_int(
                mapping.get("event_buffer_size", 200),
                "global.event_buffer_size",
            ),
            command_timeout_seconds=_require_positive_int(
                mapping.get("command_timeout_seconds", 20),
                "global.command_timeout_seconds",
            ),
            default_cooldown_seconds=_require_non_negative_int(
                mapping.get("default_cooldown_seconds", 60),
                "global.default_cooldown_seconds",
            ),
            locale_mode=_require_enum(
                mapping.get("locale_mode", "auto"),
                "global.locale_mode",
                LocaleMode,
            ).value,
            theme_mode=_require_enum(
                mapping.get("theme_mode", "auto"),
                "global.theme_mode",
                ThemeMode,
            ).value,
            system_connection=system_connection,
            tooling=ToolingConfig.from_dict(
                mapping.get("tooling", {}),
                connection_mode=system_connection.mode,
            ),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "event_buffer_size": self.event_buffer_size,
            "command_timeout_seconds": self.command_timeout_seconds,
            "default_cooldown_seconds": self.default_cooldown_seconds,
            "locale_mode": self.locale_mode,
            "theme_mode": self.theme_mode,
            "system_connection": self.system_connection.to_dict(),
            "tooling": self.tooling.to_dict(),
        }


@dataclass(frozen=True, slots=True)
class RecoveryConfig:
    type: RecoveryType
    delay_seconds: int
    command: str | None = None

    @classmethod
    def from_dict(cls, data: Any) -> "RecoveryConfig":
        mapping = _require_mapping(data, "recovery")
        recovery_type = _require_enum(mapping.get("type"), "recovery.type", RecoveryType)
        command = mapping.get("command")
        if recovery_type is RecoveryType.CUSTOM_COMMAND:
            command = _require_str(command, "recovery.command")
        elif command is not None:
            raise ConfigValidationError(
                "recovery.command is only valid when recovery.type is custom_command"
            )
        return cls(
            type=recovery_type,
            delay_seconds=_require_positive_int(
                mapping.get("delay_seconds"), "recovery.delay_seconds"
            ),
            command=command,
        )

    def to_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "type": self.type.value,
            "delay_seconds": self.delay_seconds,
        }
        if self.command is not None:
            payload["command"] = self.command
        return payload


@dataclass(frozen=True, slots=True)
class PingCheckConfig:
    type: str = field(init=False, default="ping")
    targets: list[str]
    enabled: bool = True
    timeout_seconds: int = 3

    @classmethod
    def from_dict(cls, data: Any) -> "PingCheckConfig":
        mapping = _require_mapping(data, "ping check")
        targets = [_require_str(target, "ping.targets[]") for target in _require_list(
            mapping.get("targets"), "ping.targets"
        )]
        return cls(
            enabled=_require_bool(mapping.get("enabled", True), "ping.enabled"),
            targets=targets,
            timeout_seconds=_require_positive_int(
                mapping.get("timeout_seconds", 3), "ping.timeout_seconds"
            ),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": self.type,
            "enabled": self.enabled,
            "targets": list(self.targets),
            "timeout_seconds": self.timeout_seconds,
        }


@dataclass(frozen=True, slots=True)
class HttpCheckConfig:
    type: str = field(init=False, default="http")
    urls: list[str]
    enabled: bool = True
    timeout_seconds: int = 5

    @classmethod
    def from_dict(cls, data: Any) -> "HttpCheckConfig":
        mapping = _require_mapping(data, "http check")
        urls = [_require_str(url, "http.urls[]") for url in _require_list(
            mapping.get("urls"), "http.urls"
        )]
        return cls(
            enabled=_require_bool(mapping.get("enabled", True), "http.enabled"),
            urls=urls,
            timeout_seconds=_require_positive_int(
                mapping.get("timeout_seconds", 5), "http.timeout_seconds"
            ),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": self.type,
            "enabled": self.enabled,
            "urls": list(self.urls),
            "timeout_seconds": self.timeout_seconds,
        }


@dataclass(frozen=True, slots=True)
class IpRegexCheckConfig:
    type: str = field(init=False, default="ip_regex")
    patterns: list[str]
    enabled: bool = True
    mode: IpRegexMode = IpRegexMode.ALLOW
    ipv4_only: bool = True

    @classmethod
    def from_dict(cls, data: Any) -> "IpRegexCheckConfig":
        mapping = _require_mapping(data, "ip_regex check")
        patterns = [_require_str(pattern, "ip_regex.patterns[]") for pattern in _require_list(
            mapping.get("patterns"), "ip_regex.patterns"
        )]
        return cls(
            enabled=_require_bool(mapping.get("enabled", True), "ip_regex.enabled"),
            mode=_require_enum(mapping.get("mode"), "ip_regex.mode", IpRegexMode),
            patterns=patterns,
            ipv4_only=_require_bool(mapping.get("ipv4_only", True), "ip_regex.ipv4_only"),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "type": self.type,
            "enabled": self.enabled,
            "mode": self.mode.value,
            "patterns": list(self.patterns),
            "ipv4_only": self.ipv4_only,
        }


WanCheckConfig: TypeAlias = PingCheckConfig | HttpCheckConfig | IpRegexCheckConfig


def _check_from_dict(data: Any) -> WanCheckConfig:
    mapping = _require_mapping(data, "check")
    check_type = _require_str(mapping.get("type"), "check.type")
    if check_type == "ping":
        return PingCheckConfig.from_dict(mapping)
    if check_type == "http":
        return HttpCheckConfig.from_dict(mapping)
    if check_type == "ip_regex":
        return IpRegexCheckConfig.from_dict(mapping)
    raise ConfigValidationError(
        "check.type must be one of: ping, http, ip_regex"
    )


@dataclass(frozen=True, slots=True)
class WanConfig:
    id: str
    enabled: bool
    display_name: str
    interface_name: str
    device_name: str | None
    runtime_interface_name: str | None
    check_mode: CheckMode
    check_interval_seconds: int
    failure_threshold: int
    cooldown_seconds: int
    checks: list[WanCheckConfig]
    recovery: RecoveryConfig

    @classmethod
    def from_dict(cls, data: Any) -> "WanConfig":
        mapping = _require_mapping(data, "wan")
        checks = [_check_from_dict(check) for check in _require_list(mapping.get("checks"), "wan.checks")]
        return cls(
            id=_require_str(mapping.get("id"), "wan.id"),
            enabled=_require_bool(mapping.get("enabled"), "wan.enabled"),
            display_name=_require_str(mapping.get("display_name"), "wan.display_name"),
            interface_name=_require_str(mapping.get("interface_name"), "wan.interface_name"),
            device_name=(
                _require_str(mapping.get("device_name"), "wan.device_name")
                if mapping.get("device_name") is not None
                else None
            ),
            runtime_interface_name=(
                _require_str(mapping.get("runtime_interface_name"), "wan.runtime_interface_name")
                if mapping.get("runtime_interface_name") is not None
                else None
            ),
            check_mode=_require_enum(mapping.get("check_mode", "all"), "wan.check_mode", CheckMode),
            check_interval_seconds=_require_positive_int(
                mapping.get("check_interval_seconds"), "wan.check_interval_seconds"
            ),
            failure_threshold=_require_positive_int(
                mapping.get("failure_threshold"), "wan.failure_threshold"
            ),
            cooldown_seconds=_require_non_negative_int(
                mapping.get("cooldown_seconds"), "wan.cooldown_seconds"
            ),
            checks=checks,
            recovery=RecoveryConfig.from_dict(mapping.get("recovery")),
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "enabled": self.enabled,
            "display_name": self.display_name,
            "interface_name": self.interface_name,
            "device_name": self.device_name,
            "runtime_interface_name": self.runtime_interface_name,
            "check_mode": self.check_mode.value,
            "check_interval_seconds": self.check_interval_seconds,
            "failure_threshold": self.failure_threshold,
            "cooldown_seconds": self.cooldown_seconds,
            "checks": [check.to_dict() for check in self.checks],
            "recovery": self.recovery.to_dict(),
        }


def build_default_wan_config(interface_name: str) -> WanConfig:
    normalized_id = "".join(
        character.lower() if character.isalnum() else "-"
        for character in interface_name
    ).strip("-")
    while "--" in normalized_id:
        normalized_id = normalized_id.replace("--", "-")

    return WanConfig.from_dict(
        {
            "id": f"wan-{normalized_id or 'interface'}",
            "enabled": False,
            "display_name": interface_name,
            "interface_name": interface_name,
            "device_name": None,
            "runtime_interface_name": None,
            "check_mode": "all",
            "check_interval_seconds": 10,
            "failure_threshold": 3,
            "cooldown_seconds": 60,
            "checks": [
                {
                    "type": "ping",
                    "enabled": True,
                    "targets": ["223.5.5.5"],
                    "timeout_seconds": 3,
                }
            ],
            "recovery": {
                "type": "redial",
                "delay_seconds": 3,
            },
        }
    )


def normalize_app_config_for_runtime(config: "AppConfig") -> "AppConfig":
    mode = config.global_settings.system_connection.mode
    tooling = config.global_settings.tooling

    if mode is SystemConnectionMode.HOST:
        normalized_tooling = ToolingConfig(
            interface_discovery=tooling.interface_discovery,
            ping=tooling.ping,
            http=tooling.http,
            restart_interface=RecoveryTool.UBUS,
            redial=RecoveryTool.IFUP,
        )
        normalized_wans = [
            WanConfig(
                id=wan.id,
                enabled=wan.enabled,
                display_name=wan.display_name,
                interface_name=wan.interface_name,
                device_name=wan.device_name,
                runtime_interface_name=wan.runtime_interface_name,
                check_mode=wan.check_mode,
                check_interval_seconds=wan.check_interval_seconds,
                failure_threshold=wan.failure_threshold,
                cooldown_seconds=wan.cooldown_seconds,
                checks=list(wan.checks),
                recovery=RecoveryConfig(
                    type=(
                        RecoveryType.RESTART_INTERFACE
                        if wan.recovery.type in {RecoveryType.REDIAL, RecoveryType.REBOOT_DEVICE}
                        else wan.recovery.type
                    ),
                    delay_seconds=wan.recovery.delay_seconds,
                    command=wan.recovery.command,
                ),
            )
            for wan in config.wans
        ]
    else:
        normalized_tooling = ToolingConfig(
            interface_discovery=tooling.interface_discovery,
            ping=tooling.ping,
            http=tooling.http,
            restart_interface=(
                tooling.restart_interface
                if tooling.restart_interface in {RecoveryTool.UBUS, RecoveryTool.IFDOWN_IFUP}
                else RecoveryTool.UBUS
            ),
            redial=RecoveryTool.IFUP,
        )
        normalized_wans = list(config.wans)

    if normalized_tooling == tooling and normalized_wans == config.wans:
        return config

    return AppConfig(
        global_settings=GlobalSettings(
            event_buffer_size=config.global_settings.event_buffer_size,
            command_timeout_seconds=config.global_settings.command_timeout_seconds,
            default_cooldown_seconds=config.global_settings.default_cooldown_seconds,
            locale_mode=config.global_settings.locale_mode,
            theme_mode=config.global_settings.theme_mode,
            system_connection=config.global_settings.system_connection,
            tooling=normalized_tooling,
        ),
        wans=normalized_wans,
    )


@dataclass(frozen=True, slots=True)
class AppConfig:
    global_settings: GlobalSettings
    wans: list[WanConfig]

    @classmethod
    def from_dict(cls, data: Any) -> "AppConfig":
        mapping = _require_mapping(data, "config")
        return cls(
            global_settings=GlobalSettings.from_dict(mapping.get("global")),
            wans=[WanConfig.from_dict(wan) for wan in _require_list(mapping.get("wans"), "config.wans")],
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "global": self.global_settings.to_dict(),
            "wans": [wan.to_dict() for wan in self.wans],
        }
