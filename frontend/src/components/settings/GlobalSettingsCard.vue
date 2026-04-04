<template>
  <section class="global-settings-card" :aria-label="t(resolvedLocale, 'settings.global.aria')">
    <header class="global-settings-card__header">
      <div>
        <p class="global-settings-card__eyebrow">
          {{ t(resolvedLocale, "settings.global.eyebrow") }}
        </p>
        <h2>{{ t(resolvedLocale, "settings.global.title") }}</h2>
      </div>
      <p class="global-settings-card__summary">
        {{ t(resolvedLocale, "settings.global.summary") }}
      </p>
    </header>

    <p v-if="error" class="global-settings-card__error" role="alert">
      {{ t(resolvedLocale, "settings.global.error") }}: {{ error }}
    </p>

    <form class="global-settings-card__form" @submit.prevent="submit">
      <BaseField :label="t(resolvedLocale, 'settings.global.eventBufferSize')" required>
        <input v-model.number="draft.event_buffer_size" class="field-control" min="1" type="number" />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.commandTimeoutSeconds')" required>
        <input
          v-model.number="draft.command_timeout_seconds"
          class="field-control"
          min="1"
          type="number"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.defaultCooldownSeconds')" required>
        <input
          v-model.number="draft.default_cooldown_seconds"
          class="field-control"
          min="0"
          type="number"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.language')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'settings.global.language')"
          :model-value="draft.locale_mode ?? 'auto'"
          :options="localeModeOptions"
          @update:model-value="draft.locale_mode = $event as typeof draft.locale_mode"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.theme')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'settings.global.theme')"
          :model-value="draft.theme_mode ?? 'auto'"
          :options="themeModeOptions"
          @update:model-value="draft.theme_mode = $event as typeof draft.theme_mode"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.connectionMode')" required>
        <GlassSelect
          data-test="connection-mode"
          :label="t(resolvedLocale, 'settings.global.connectionMode')"
          :model-value="draft.system_connection.mode"
          :options="connectionModeOptions"
          @update:model-value="draft.system_connection.mode = $event as typeof draft.system_connection.mode"
        />
      </BaseField>

      <template v-if="draft.system_connection.mode === 'ssh'">
        <BaseField :label="t(resolvedLocale, 'settings.global.sshHost')" required>
          <input v-model="draft.system_connection.ssh.host" class="field-control" type="text" />
        </BaseField>

        <BaseField :label="t(resolvedLocale, 'settings.global.sshPort')" required>
          <input v-model.number="draft.system_connection.ssh.port" class="field-control" min="1" type="number" />
        </BaseField>

        <BaseField :label="t(resolvedLocale, 'settings.global.sshUsername')" required>
          <input v-model="draft.system_connection.ssh.username" class="field-control" type="text" />
        </BaseField>

        <BaseField :label="t(resolvedLocale, 'settings.global.sshAuthType')" required>
          <GlassSelect
            :label="t(resolvedLocale, 'settings.global.sshAuthType')"
            :model-value="draft.system_connection.ssh.auth_type"
            :options="sshAuthTypeOptions"
            @update:model-value="draft.system_connection.ssh.auth_type = $event as typeof draft.system_connection.ssh.auth_type"
          />
        </BaseField>

        <BaseField
          v-if="draft.system_connection.ssh.auth_type === 'password'"
          :label="t(resolvedLocale, 'settings.global.sshPassword')"
        >
          <input v-model="draft.system_connection.ssh.password" class="field-control" type="password" />
        </BaseField>

        <template v-else>
          <BaseField :label="t(resolvedLocale, 'settings.global.sshPrivateKey')">
            <textarea v-model="draft.system_connection.ssh.private_key" class="field-control field-control--textarea" />
          </BaseField>

          <BaseField :label="t(resolvedLocale, 'settings.global.sshPassphrase')">
            <input v-model="draft.system_connection.ssh.passphrase" class="field-control" type="password" />
          </BaseField>
        </template>
      </template>

      <BaseField :label="t(resolvedLocale, 'settings.global.discoveryTool')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'settings.global.discoveryTool')"
          :model-value="draft.tooling.interface_discovery"
          :options="discoveryToolOptions"
          @update:model-value="draft.tooling.interface_discovery = $event as typeof draft.tooling.interface_discovery"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.pingTool')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'settings.global.pingTool')"
          :model-value="draft.tooling.ping"
          :options="pingToolOptions"
          @update:model-value="draft.tooling.ping = $event as typeof draft.tooling.ping"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.httpTool')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'settings.global.httpTool')"
          :model-value="draft.tooling.http"
          :options="httpToolOptions"
          @update:model-value="draft.tooling.http = $event as typeof draft.tooling.http"
        />
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.restartTool')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'settings.global.restartTool')"
          :model-value="draft.tooling.restart_interface"
          :options="restartToolOptions"
          @update:model-value="draft.tooling.restart_interface = $event as typeof draft.tooling.restart_interface"
        />
      </BaseField>

      <BaseField v-if="draft.system_connection.mode === 'ssh'" :label="t(resolvedLocale, 'settings.global.redialTool')" required>
        <GlassSelect
          :label="t(resolvedLocale, 'settings.global.redialTool')"
          :model-value="draft.tooling.redial"
          :options="redialToolOptions"
          @update:model-value="draft.tooling.redial = $event as typeof draft.tooling.redial"
        />
      </BaseField>

      <footer class="global-settings-card__footer">
        <button class="secondary-button" type="button" @click="reset">
          {{ t(resolvedLocale, "settings.global.reset") }}
        </button>
        <button class="primary-button" type="submit" :disabled="saving">
          {{ saving ? t(resolvedLocale, "settings.global.saving") : t(resolvedLocale, "settings.global.save") }}
        </button>
      </footer>
    </form>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed, reactive, watch } from "vue";

import { t, type LocaleMode } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";
import type { GlobalConfig, ThemeMode } from "../../types";
import BaseField from "../ui/BaseField.vue";
import GlassSelect from "../ui/GlassSelect.vue";

const props = defineProps<{
  global: GlobalConfig;
  saving?: boolean;
  error?: string | null;
}>();

const emit = defineEmits<{
  (event: "save", value: GlobalConfig): void;
}>();

const localeStore = useLocaleStore();
const { resolvedLocale } = storeToRefs(localeStore);

const connectionModeOptions = computed(() => [
  { value: "host", label: t(resolvedLocale.value, "settings.global.connectionMode.host") },
  { value: "ssh", label: t(resolvedLocale.value, "settings.global.connectionMode.ssh") },
]);

const localeModeOptions = computed(() => {
  const modes: LocaleMode[] = ["auto", "zh-CN", "en-US"];
  return modes.map((mode) => ({
    value: mode,
    label: t(resolvedLocale.value, `locale.${mode}` as never),
  }));
});

const themeModeOptions = computed(() => {
  const modes: ThemeMode[] = ["auto", "light", "dark"];
  return modes.map((mode) => ({
    value: mode,
    label: t(resolvedLocale.value, `theme.${mode}` as never),
  }));
});

const sshAuthTypeOptions = computed(() => [
  { value: "password", label: t(resolvedLocale.value, "settings.global.sshAuthType.password") },
  { value: "key", label: t(resolvedLocale.value, "settings.global.sshAuthType.key") },
]);

const discoveryToolOptions = computed(() => [
  { value: "ubus", label: "ubus" },
  { value: "ip", label: "ip" },
]);

const pingToolOptions = computed(() => [
  { value: "ping", label: "ping" },
]);

const httpToolOptions = computed(() => [
  { value: "curl", label: "curl" },
]);

const restartToolOptions = computed(() =>
  draft.system_connection.mode === "ssh"
    ? [
        { value: "ubus", label: "ubus" },
        { value: "ifdown_ifup", label: "ifdown / ifup" },
      ]
    : [{ value: "ubus", label: "ubus" }],
);

const redialToolOptions = computed(() => [{ value: "ifup", label: "ifup" }]);

const draft = reactive<GlobalConfig>(cloneGlobal(props.global));

function applyGlobal(target: GlobalConfig, value: GlobalConfig) {
  target.event_buffer_size = value.event_buffer_size;
  target.command_timeout_seconds = value.command_timeout_seconds;
  target.default_cooldown_seconds = value.default_cooldown_seconds;
  target.locale_mode = value.locale_mode;
  target.theme_mode = value.theme_mode ?? "auto";
  target.system_connection.mode = value.system_connection.mode;
  target.system_connection.ssh.host = value.system_connection.ssh.host;
  target.system_connection.ssh.port = value.system_connection.ssh.port;
  target.system_connection.ssh.username = value.system_connection.ssh.username;
  target.system_connection.ssh.auth_type = value.system_connection.ssh.auth_type;
  target.system_connection.ssh.password = value.system_connection.ssh.password ?? null;
  target.system_connection.ssh.private_key = value.system_connection.ssh.private_key ?? null;
  target.system_connection.ssh.passphrase = value.system_connection.ssh.passphrase ?? null;
  target.tooling.interface_discovery = value.tooling.interface_discovery;
  target.tooling.ping = value.tooling.ping;
  target.tooling.http = value.tooling.http;
  target.tooling.restart_interface = value.tooling.restart_interface;
  target.tooling.redial = value.tooling.redial;
}

function cloneGlobal(value: GlobalConfig): GlobalConfig {
  return {
    event_buffer_size: value.event_buffer_size,
    command_timeout_seconds: value.command_timeout_seconds,
    default_cooldown_seconds: value.default_cooldown_seconds,
    locale_mode: value.locale_mode,
    theme_mode: value.theme_mode ?? "auto",
    system_connection: {
      mode: value.system_connection.mode,
      ssh: {
        host: value.system_connection.ssh.host,
        port: value.system_connection.ssh.port,
        username: value.system_connection.ssh.username,
        auth_type: value.system_connection.ssh.auth_type,
        password: value.system_connection.ssh.password ?? null,
        private_key: value.system_connection.ssh.private_key ?? null,
        passphrase: value.system_connection.ssh.passphrase ?? null,
      },
    },
    tooling: {
      interface_discovery: value.tooling.interface_discovery,
      ping: value.tooling.ping,
      http: value.tooling.http,
      restart_interface: value.tooling.restart_interface,
      redial: value.tooling.redial,
    },
  };
}

watch(
  () => props.global,
  (value) => {
    applyGlobal(draft, cloneGlobal(value));
  },
  { immediate: true, deep: true },
);

watch(
  () => draft.system_connection.mode,
  (mode) => {
    if (mode === "host") {
      draft.tooling.restart_interface = "ubus";
      draft.tooling.redial = "ifup";
      return;
    }

    if (draft.tooling.restart_interface !== "ubus" && draft.tooling.restart_interface !== "ifdown_ifup") {
      draft.tooling.restart_interface = "ubus";
    }
    draft.tooling.redial = "ifup";
  },
);

function reset() {
  applyGlobal(draft, cloneGlobal(props.global));
}

function submit() {
  if (props.saving) {
    return;
  }

  emit("save", cloneGlobal(draft));
}
</script>

<style scoped>
.global-settings-card {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  gap: 20px;
  align-content: start;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  padding: 22px;
  border-radius: 28px;
  border: 1px solid var(--surface-border);
  background: var(--glass-panel-bg);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: var(--glass-surface-shadow);
}

.global-settings-card__header {
  display: grid;
  gap: 10px;
}

.global-settings-card__eyebrow {
  margin: 0;
  font-size: 0.72rem;
  font-weight: 800;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--accent);
}

.global-settings-card h2 {
  margin: 0;
  font-size: 1.1rem;
}

.global-settings-card__summary {
  margin: 0;
  color: var(--muted);
}

.global-settings-card__error {
  margin: 0;
  padding: 12px 14px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--error, #d92d20) 12%, var(--glass-panel-bg-strong));
  color: var(--error, #d92d20);
  font-weight: 600;
  border: 1px solid color-mix(in srgb, var(--error, #d92d20) 18%, var(--surface-border));
}

.global-settings-card__form {
  display: grid;
  gap: 12px;
  min-height: 0;
  overflow: auto;
  align-content: start;
  padding-right: 4px;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--accent) 28%, transparent) transparent;
}

.global-settings-card__form::-webkit-scrollbar {
  width: 10px;
}

.global-settings-card__form::-webkit-scrollbar-track {
  background: transparent;
}

.global-settings-card__form::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 28%, rgba(255, 255, 255, 0.08));
  background-clip: padding-box;
}

.global-settings-card__footer {
  display: flex;
  justify-content: end;
  gap: 12px;
}

.primary-button,
.secondary-button {
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font-weight: 700;
}

.secondary-button {
  padding: 8px 12px;
  color: var(--text);
  background: var(--glass-control-bg);
  box-shadow: var(--glass-floating-shadow);
}

.primary-button {
  padding: 10px 16px;
  color: white;
  background: linear-gradient(180deg, color-mix(in srgb, var(--accent) 88%, white 12%), var(--accent));
}

.field-control {
  width: 100%;
  border: 1px solid var(--surface-border);
  border-radius: 16px;
  background: var(--glass-control-bg);
  color: var(--text);
  padding: 12px 14px;
  outline: none;
}

.field-control--textarea {
  min-height: 120px;
  resize: vertical;
}

@media (max-width: 720px) {
  .global-settings-card__footer {
    flex-direction: column;
  }

  .global-settings-card__footer > * {
    width: 100%;
  }
}
</style>
