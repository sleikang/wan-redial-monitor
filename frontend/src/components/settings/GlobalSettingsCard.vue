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

      <BaseField :label="t(resolvedLocale, 'settings.global.connectionMode')" required>
        <select v-model="draft.system_connection.mode" data-test="connection-mode" class="field-control">
          <option value="host">{{ t(resolvedLocale, "settings.global.connectionMode.host") }}</option>
          <option value="ssh">{{ t(resolvedLocale, "settings.global.connectionMode.ssh") }}</option>
        </select>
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
          <select v-model="draft.system_connection.ssh.auth_type" class="field-control">
            <option value="password">{{ t(resolvedLocale, "settings.global.sshAuthType.password") }}</option>
            <option value="key">{{ t(resolvedLocale, "settings.global.sshAuthType.key") }}</option>
          </select>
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
        <select v-model="draft.tooling.interface_discovery" class="field-control">
          <option value="ip">ip</option>
          <option value="ubus">ubus</option>
          <option value="ifstatus">ifstatus</option>
        </select>
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.pingTool')" required>
        <select v-model="draft.tooling.ping" class="field-control">
          <option value="ping">ping</option>
        </select>
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.httpTool')" required>
        <select v-model="draft.tooling.http" class="field-control">
          <option value="uclient-fetch">uclient-fetch</option>
          <option value="wget">wget</option>
          <option value="curl">curl</option>
        </select>
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.restartTool')" required>
        <select v-model="draft.tooling.restart_interface" class="field-control">
          <option value="ifupdown">ifupdown</option>
          <option value="ubus">ubus</option>
        </select>
      </BaseField>

      <BaseField :label="t(resolvedLocale, 'settings.global.redialTool')" required>
        <select v-model="draft.tooling.redial" class="field-control">
          <option value="ifupdown">ifupdown</option>
          <option value="ubus">ubus</option>
        </select>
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
import { reactive, watch } from "vue";

import { t } from "../../i18n";
import { useLocaleStore } from "../../stores/locale";
import type { GlobalConfig } from "../../types";
import BaseField from "../ui/BaseField.vue";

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

const draft = reactive<GlobalConfig>({
  event_buffer_size: props.global.event_buffer_size,
  command_timeout_seconds: props.global.command_timeout_seconds,
  default_cooldown_seconds: props.global.default_cooldown_seconds,
  system_connection: {
    mode: props.global.system_connection.mode,
    ssh: {
      host: props.global.system_connection.ssh.host,
      port: props.global.system_connection.ssh.port,
      username: props.global.system_connection.ssh.username,
      auth_type: props.global.system_connection.ssh.auth_type,
      password: props.global.system_connection.ssh.password ?? null,
      private_key: props.global.system_connection.ssh.private_key ?? null,
      passphrase: props.global.system_connection.ssh.passphrase ?? null,
    },
  },
  tooling: {
    interface_discovery: props.global.tooling.interface_discovery,
    ping: props.global.tooling.ping,
    http: props.global.tooling.http,
    restart_interface: props.global.tooling.restart_interface,
    redial: props.global.tooling.redial,
  },
});

function cloneGlobal(value: GlobalConfig): GlobalConfig {
  return {
    event_buffer_size: value.event_buffer_size,
    command_timeout_seconds: value.command_timeout_seconds,
    default_cooldown_seconds: value.default_cooldown_seconds,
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
    Object.assign(draft, cloneGlobal(value));
  },
  { immediate: true, deep: true },
);

function reset() {
  Object.assign(draft, cloneGlobal(props.global));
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
  gap: 20px;
  align-content: start;
  padding: 22px;
  border-radius: 28px;
  border: 1px solid var(--surface-border);
  background: rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 18px 50px rgba(16, 33, 63, 0.08);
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
  background: color-mix(in srgb, var(--error, #d92d20) 14%, transparent);
  color: var(--error, #d92d20);
  font-weight: 600;
}

.global-settings-card__form {
  display: grid;
  gap: 12px;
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
  background: rgba(255, 255, 255, 0.24);
}

.primary-button {
  padding: 10px 16px;
  color: white;
  background: var(--accent);
}

.field-control {
  width: 100%;
  border: 1px solid var(--surface-border);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.2);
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
