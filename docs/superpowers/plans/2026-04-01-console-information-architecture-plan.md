# Console Information Architecture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the frontend console into dedicated `Monitor`, `Settings`, `Logs`, and `System` sections with responsive desktop/mobile navigation while preserving existing monitoring, editing, realtime, theme, and i18n behavior.

**Architecture:** Keep the current Vue 3 + Pinia application, but move from a single dashboard shell to explicit client-side routes. Introduce a thin app-layout layer, split page responsibilities into focused route views, and reuse existing data sources through smaller stores and page components instead of duplicating API logic.

**Tech Stack:** Vue 3, TypeScript, Pinia, Vue Router, Vitest, Vite

---

## File Structure

### Existing files to modify

- `frontend/package.json`
  - Add `vue-router` as a runtime dependency.
- `frontend/src/main.ts`
  - Register the router before mounting the app.
- `frontend/src/App.vue`
  - Replace the current one-page dashboard composition with a route layout shell.
- `frontend/src/styles.css`
  - Add the new layout, navigation, page grid, and responsive styles.
- `frontend/src/i18n/messages/zh-CN.ts`
  - Add navigation, page titles, filters, system cards, and new layout strings.
- `frontend/src/i18n/messages/en-US.ts`
  - Add the matching English strings.
- `frontend/src/stores/app.ts`
  - Keep shared config/event/status loading, but expose helpers for page-level views.
- `frontend/src/stores/__tests__/app.spec.ts`
  - Cover any new store helpers used by the pages.
- `frontend/src/components/SystemHeader.vue`
  - Refit the header to work inside the new app shell and route pages.
- `frontend/src/components/EventStream.vue`
  - Add compact and expanded variants so `Monitor` and `Logs` can share the same source.
- `frontend/src/components/WanCard.vue`
  - Tune card actions and status blocks for the monitor page.
- `frontend/src/components/WanEditorDrawer.vue`
  - Integrate with the new settings page flow.

### New files to create

- `frontend/src/router.ts`
  - Define `/monitor`, `/settings`, `/logs`, and `/system`, with `/` redirecting to `/monitor`.
- `frontend/src/components/AppNavigation.vue`
  - Shared desktop sidebar and mobile bottom navigation.
- `frontend/src/components/PageHeader.vue`
  - Shared page title, subtitle, language, and status area.
- `frontend/src/components/monitor/MonitorOverview.vue`
  - Host the monitor-page WAN cards and quick actions.
- `frontend/src/components/logs/LogFilters.vue`
  - Log filter bar for WAN, type, and keyword filtering.
- `frontend/src/components/logs/LogList.vue`
  - Reusable event timeline/list surface.
- `frontend/src/components/logs/LogDetailPanel.vue`
  - Selected-event detail drawer/panel.
- `frontend/src/components/settings/WanSettingsWorkspace.vue`
  - Settings shell with WAN selector and secondary tabs.
- `frontend/src/components/settings/GlobalSettingsCard.vue`
  - Global settings card.
- `frontend/src/components/system/SystemStatusPanel.vue`
  - Runtime/service state summary.
- `frontend/src/components/system/InterfaceDiscoveryPanel.vue`
  - OpenWrt interface discovery summary.
- `frontend/src/components/system/ConfigFilePanel.vue`
  - YAML file status and config import/export affordances.
- `frontend/src/components/system/MaintenancePanel.vue`
  - Reload/discovery/log maintenance actions.
- `frontend/src/stores/navigation.ts`
  - Track current layout preferences and mobile nav state if needed.
- `frontend/src/stores/logs.ts`
  - Maintain selected event and derived filtered event list.
- `frontend/src/views/MonitorView.vue`
  - Top-level monitor route.
- `frontend/src/views/SettingsView.vue`
  - Top-level settings route.
- `frontend/src/views/LogsView.vue`
  - Top-level logs route.
- `frontend/src/views/SystemView.vue`
  - Top-level system route.
- `frontend/src/components/__tests__/AppNavigation.spec.ts`
  - Route navigation and active-state coverage.
- `frontend/src/components/__tests__/LogFilters.spec.ts`
  - Filter behavior coverage.
- `frontend/src/views/__tests__/app-routing.spec.ts`
  - Full-shell route rendering and redirect coverage.

### Runtime assumptions

- The existing backend API remains unchanged for this refactor.
- `System` page maintenance cards may initially use placeholder buttons wired to existing available APIs only; no new backend endpoints are required in this plan.
- Existing uncommitted backend Docker/Sanic fixes remain out of scope for this plan and must not be overwritten.

---

### Task 1: Add Routing And App Shell Foundations

**Files:**
- Modify: `frontend/package.json`
- Modify: `frontend/src/main.ts`
- Modify: `frontend/src/App.vue`
- Create: `frontend/src/router.ts`
- Create: `frontend/src/components/AppNavigation.vue`
- Create: `frontend/src/components/PageHeader.vue`
- Test: `frontend/src/views/__tests__/app-routing.spec.ts`

- [ ] **Step 1: Write the failing routing test**

```ts
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";

import App from "../../App.vue";
import { router } from "../../router";

describe("app routing", () => {
  beforeEach(async () => {
    setActivePinia(createPinia());
    router.push("/");
    await router.isReady();
  });

  it("redirects the root route to monitor", async () => {
    mount(App, {
      global: {
        plugins: [createPinia(), router],
      },
    });

    expect(router.currentRoute.value.path).toBe("/monitor");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/views/__tests__/app-routing.spec.ts`  
Expected: FAIL with `Cannot find module '../../router'` or missing router plugin setup.

- [ ] **Step 3: Write the minimal router and layout implementation**

```ts
// frontend/src/router.ts
import { createRouter, createWebHistory } from "vue-router";

import LogsView from "./views/LogsView.vue";
import MonitorView from "./views/MonitorView.vue";
import SettingsView from "./views/SettingsView.vue";
import SystemView from "./views/SystemView.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: "/", redirect: "/monitor" },
    { path: "/monitor", component: MonitorView },
    { path: "/settings", component: SettingsView },
    { path: "/logs", component: LogsView },
    { path: "/system", component: SystemView },
  ],
});
```

```vue
<!-- frontend/src/App.vue -->
<template>
  <main class="app-shell" :lang="resolvedLocale">
    <div class="ambient ambient--one"></div>
    <div class="ambient ambient--two"></div>
    <section class="console-shell hero-card">
      <AppNavigation />
      <div class="console-content">
        <RouterView />
      </div>
    </section>
  </main>
</template>
```

```ts
// frontend/src/main.ts
import { createPinia } from "pinia";
import { createApp } from "vue";

import App from "./App.vue";
import { router } from "./router";
import "./styles.css";

const app = createApp(App);
app.use(createPinia());
app.use(router);
app.mount("#app");
```

- [ ] **Step 4: Add the navigation component and route placeholders**

```vue
<!-- frontend/src/components/AppNavigation.vue -->
<template>
  <nav class="app-navigation" :aria-label="t(locale, 'nav.primary')">
    <RouterLink v-for="item in items" :key="item.to" :to="item.to" class="nav-pill">
      {{ t(locale, item.label) }}
    </RouterLink>
  </nav>
</template>
```

```vue
<!-- frontend/src/views/MonitorView.vue -->
<template><section class="route-view">monitor</section></template>
```

```vue
<!-- frontend/src/views/SettingsView.vue -->
<template><section class="route-view">settings</section></template>
```

```vue
<!-- frontend/src/views/LogsView.vue -->
<template><section class="route-view">logs</section></template>
```

```vue
<!-- frontend/src/views/SystemView.vue -->
<template><section class="route-view">system</section></template>
```

- [ ] **Step 5: Run the targeted test and typecheck**

Run: `npm test -- src/views/__tests__/app-routing.spec.ts`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/package.json frontend/src/main.ts frontend/src/App.vue frontend/src/router.ts frontend/src/components/AppNavigation.vue frontend/src/components/PageHeader.vue frontend/src/views frontend/src/views/__tests__/app-routing.spec.ts
git commit -m "feat: add routed console shell"
```

### Task 2: Build Shared Navigation Copy And Header States

**Files:**
- Modify: `frontend/src/components/SystemHeader.vue`
- Modify: `frontend/src/i18n/messages/zh-CN.ts`
- Modify: `frontend/src/i18n/messages/en-US.ts`
- Modify: `frontend/src/styles.css`
- Create: `frontend/src/components/__tests__/AppNavigation.spec.ts`
- Create: `frontend/src/components/PageHeader.vue`

- [ ] **Step 1: Write the failing navigation/header tests**

```ts
import { mount } from "@vue/test-utils";
import { createRouter, createWebHistory } from "vue-router";
import { describe, expect, it } from "vitest";

import AppNavigation from "../AppNavigation.vue";

describe("AppNavigation", () => {
  it("shows four primary sections", () => {
    const router = createRouter({
      history: createWebHistory(),
      routes: [{ path: "/monitor", component: { template: "<div />" } }],
    });

    const wrapper = mount(AppNavigation, {
      global: { plugins: [router] },
    });

    expect(wrapper.text()).toContain("Monitor");
    expect(wrapper.text()).toContain("Settings");
    expect(wrapper.text()).toContain("Logs");
    expect(wrapper.text()).toContain("System");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/__tests__/AppNavigation.spec.ts`  
Expected: FAIL because the component copy keys and layout are not implemented yet.

- [ ] **Step 3: Add localized navigation/header copy**

```ts
// frontend/src/i18n/messages/en-US.ts
export default {
  nav: {
    primary: "Primary navigation",
    monitor: "Monitor",
    settings: "Settings",
    logs: "Logs",
    system: "System",
  },
  page: {
    monitorTitle: "WAN monitor",
    monitorSubtitle: "Live health, IP state, and recovery controls.",
    settingsTitle: "Configuration",
    settingsSubtitle: "Tune WAN checks and global behavior.",
    logsTitle: "Logs",
    logsSubtitle: "Inspect events, recoveries, and config changes.",
    systemTitle: "System",
    systemSubtitle: "Inspect runtime, interfaces, and maintenance tools.",
  },
};
```

```ts
// frontend/src/i18n/messages/zh-CN.ts
export default {
  nav: {
    primary: "主导航",
    monitor: "监控",
    settings: "配置",
    logs: "日志",
    system: "系统",
  },
  page: {
    monitorTitle: "WAN 监控",
    monitorSubtitle: "查看实时连通性、IP 状态与恢复操作。",
    settingsTitle: "配置",
    settingsSubtitle: "调整 WAN 检测规则与全局行为。",
    logsTitle: "日志",
    logsSubtitle: "查看检测、恢复与配置变更事件。",
    systemTitle: "系统",
    systemSubtitle: "查看运行状态、接口发现与维护工具。",
  },
};
```

- [ ] **Step 4: Implement responsive navigation and page header styling**

```vue
<!-- frontend/src/components/PageHeader.vue -->
<template>
  <header class="page-header">
    <div>
      <p class="page-header__eyebrow">{{ eyebrow }}</p>
      <h1>{{ title }}</h1>
      <p class="page-header__subtitle">{{ subtitle }}</p>
    </div>
    <SystemHeader v-bind="headerProps" />
  </header>
</template>
```

```css
/* frontend/src/styles.css */
.console-shell {
  display: grid;
  grid-template-columns: 15rem minmax(0, 1fr);
  gap: 1.5rem;
}

@media (max-width: 900px) {
  .console-shell {
    grid-template-columns: 1fr;
    padding-bottom: 5.5rem;
  }

  .app-navigation {
    position: fixed;
    inset: auto 1rem 1rem 1rem;
  }
}
```

- [ ] **Step 5: Run tests and build checks**

Run: `npm test -- src/components/__tests__/AppNavigation.spec.ts`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/AppNavigation.vue frontend/src/components/PageHeader.vue frontend/src/components/SystemHeader.vue frontend/src/i18n/messages/en-US.ts frontend/src/i18n/messages/zh-CN.ts frontend/src/styles.css frontend/src/components/__tests__/AppNavigation.spec.ts
git commit -m "feat: add responsive console navigation"
```

### Task 3: Move The Current Dashboard Into Monitor View

**Files:**
- Modify: `frontend/src/views/MonitorView.vue`
- Create: `frontend/src/components/monitor/MonitorOverview.vue`
- Modify: `frontend/src/components/WanCard.vue`
- Modify: `frontend/src/components/EventStream.vue`
- Modify: `frontend/src/App.spec.ts`
- Test: `frontend/src/components/__tests__/WanCard.spec.ts`

- [ ] **Step 1: Write the failing monitor view test**

```ts
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it } from "vitest";

import MonitorView from "../../views/MonitorView.vue";
import { useAppStore } from "../../stores/app";

describe("MonitorView", () => {
  it("renders WAN cards and events together", () => {
    setActivePinia(createPinia());
    const store = useAppStore();
    store.wans = [{ id: "wan", display_name: "Main WAN" }] as never[];
    const wrapper = mount(MonitorView, { global: { plugins: [createPinia()] } });
    expect(wrapper.text()).toContain("Main WAN");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/App.spec.ts src/components/__tests__/WanCard.spec.ts`  
Expected: FAIL because `MonitorView` does not yet own the monitor dashboard.

- [ ] **Step 3: Move the existing WAN grid and realtime stream into the monitor route**

```vue
<!-- frontend/src/views/MonitorView.vue -->
<template>
  <section class="route-view route-view--monitor">
    <PageHeader
      :eyebrow="t(locale, 'nav.monitor')"
      :title="t(locale, 'page.monitorTitle')"
      :subtitle="t(locale, 'page.monitorSubtitle')"
    />
    <MonitorOverview />
  </section>
</template>
```

```vue
<!-- frontend/src/components/monitor/MonitorOverview.vue -->
<template>
  <section class="monitor-layout">
    <section class="dashboard-grid wan-grid">
      <WanCard
        v-for="wan in store.wans"
        :key="wan.id"
        :selected="wan.id === store.selectedWanId"
        :wan="wan"
        @edit="store.openWanEditor(wan.id)"
      />
    </section>
    <EventStream :items="store.events" variant="compact" />
    <WanEditorDrawer
      :open="Boolean(store.selectedWan)"
      :saving="store.savingWanId === store.selectedWanId"
      :wan="store.selectedWan"
      @close="store.closeWanEditor()"
      @save="handleSave"
    />
  </section>
</template>
```

- [ ] **Step 4: Add compact EventStream/WanCard variants needed by monitor**

```ts
// EventStream prop contract
const props = withDefaults(
  defineProps<{
    items: WanEvent[];
    variant?: "compact" | "full";
  }>(),
  { variant: "full" },
);
```

```vue
<!-- WanCard should expose a stronger summary section -->
<div class="wan-card__summary">
  <span>{{ currentIpLabel }}</span>
  <span>{{ failureLabel }}</span>
  <span>{{ recoveryLabel }}</span>
</div>
```

- [ ] **Step 5: Run tests and typecheck**

Run: `npm test -- src/App.spec.ts src/components/__tests__/WanCard.spec.ts`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/views/MonitorView.vue frontend/src/components/monitor/MonitorOverview.vue frontend/src/components/WanCard.vue frontend/src/components/EventStream.vue frontend/src/App.spec.ts frontend/src/components/__tests__/WanCard.spec.ts
git commit -m "feat: move dashboard into monitor view"
```

### Task 4: Split Configuration Into A Dedicated Settings Workspace

**Files:**
- Create: `frontend/src/views/SettingsView.vue`
- Create: `frontend/src/components/settings/WanSettingsWorkspace.vue`
- Create: `frontend/src/components/settings/GlobalSettingsCard.vue`
- Modify: `frontend/src/components/WanEditorDrawer.vue`
- Modify: `frontend/src/stores/app.ts`
- Test: `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

- [ ] **Step 1: Write the failing settings workspace test**

```ts
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it } from "vitest";

import SettingsView from "../../views/SettingsView.vue";
import { useAppStore } from "../../stores/app";

describe("SettingsView", () => {
  it("shows WAN configuration and global configuration tabs", () => {
    setActivePinia(createPinia());
    const store = useAppStore();
    store.wans = [{ id: "wan", display_name: "Main WAN" }] as never[];
    const wrapper = mount(SettingsView, { global: { plugins: [createPinia()] } });
    expect(wrapper.text()).toContain("WAN");
    expect(wrapper.text()).toContain("Global");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts`  
Expected: FAIL because the drawer is still shaped only for the old single-page workflow.

- [ ] **Step 3: Create the settings route and workspace**

```vue
<!-- frontend/src/views/SettingsView.vue -->
<template>
  <section class="route-view route-view--settings">
    <PageHeader
      :eyebrow="t(locale, 'nav.settings')"
      :title="t(locale, 'page.settingsTitle')"
      :subtitle="t(locale, 'page.settingsSubtitle')"
    />
    <WanSettingsWorkspace />
  </section>
</template>
```

```vue
<!-- frontend/src/components/settings/WanSettingsWorkspace.vue -->
<template>
  <section class="settings-layout">
    <aside class="settings-sidebar">
      <button
        v-for="wan in store.wans"
        :key="wan.id"
        class="settings-sidebar__item"
        @click="store.openWanEditor(wan.id)"
      >
        {{ wan.display_name }}
      </button>
    </aside>

    <section class="settings-workspace">
      <div class="segmented-tabs">
        <button @click="tab = 'wan'">WAN</button>
        <button @click="tab = 'global'">Global</button>
      </div>
      <WanEditorDrawer v-if="tab === 'wan'" ... />
      <GlobalSettingsCard v-else />
    </section>
  </section>
</template>
```

- [ ] **Step 4: Add dedicated global settings editing and app-store helpers**

```ts
// frontend/src/stores/app.ts
actions: {
  selectFirstWan() {
    if (!this.selectedWanId && this.wans.length > 0) {
      this.selectedWanId = this.wans[0].id;
    }
  },
}
```

```vue
<!-- frontend/src/components/settings/GlobalSettingsCard.vue -->
<template>
  <section class="glass-card">
    <h2>{{ t(locale, "settings.globalTitle") }}</h2>
    <BaseField ... />
  </section>
</template>
```

- [ ] **Step 5: Run focused tests and build**

Run: `npm test -- src/components/__tests__/WanEditorDrawer.spec.ts src/stores/__tests__/app.spec.ts`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/views/SettingsView.vue frontend/src/components/settings/WanSettingsWorkspace.vue frontend/src/components/settings/GlobalSettingsCard.vue frontend/src/components/WanEditorDrawer.vue frontend/src/stores/app.ts frontend/src/components/__tests__/WanEditorDrawer.spec.ts frontend/src/stores/__tests__/app.spec.ts
git commit -m "feat: add dedicated settings workspace"
```

### Task 5: Create Logs Route With Filtering And Detail View

**Files:**
- Create: `frontend/src/views/LogsView.vue`
- Create: `frontend/src/components/logs/LogFilters.vue`
- Create: `frontend/src/components/logs/LogList.vue`
- Create: `frontend/src/components/logs/LogDetailPanel.vue`
- Create: `frontend/src/stores/logs.ts`
- Create: `frontend/src/components/__tests__/LogFilters.spec.ts`

- [ ] **Step 1: Write the failing log filter test**

```ts
import { setActivePinia, createPinia } from "pinia";
import { describe, expect, it } from "vitest";

import { useLogsStore } from "../../stores/logs";

describe("logs store", () => {
  it("filters events by WAN id and type", () => {
    setActivePinia(createPinia());
    const store = useLogsStore();
    store.items = [
      { wan_id: "wan", type: "recovery", message: "A" },
      { wan_id: "wanb", type: "check", message: "B" },
    ] as never[];

    store.filters.wanId = "wan";
    store.filters.type = "recovery";

    expect(store.filteredItems).toHaveLength(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/components/__tests__/LogFilters.spec.ts`  
Expected: FAIL because the logs store and filter component do not exist yet.

- [ ] **Step 3: Implement logs store and derived filtering**

```ts
// frontend/src/stores/logs.ts
import { defineStore } from "pinia";

export const useLogsStore = defineStore("logs", {
  state: () => ({
    selectedEventId: null as string | null,
    filters: {
      wanId: "all",
      type: "all",
      query: "",
    },
  }),
  getters: {
    filteredItems(): WanEvent[] {
      const app = useAppStore();
      return app.events.filter((event) => {
        const wanMatch = this.filters.wanId === "all" || event.wan_id === this.filters.wanId;
        const typeMatch = this.filters.type === "all" || event.type === this.filters.type;
        const queryMatch =
          this.filters.query.length === 0 ||
          event.message.toLowerCase().includes(this.filters.query.toLowerCase());
        return wanMatch && typeMatch && queryMatch;
      });
    },
  },
});
```

- [ ] **Step 4: Build the logs route**

```vue
<!-- frontend/src/views/LogsView.vue -->
<template>
  <section class="route-view route-view--logs">
    <PageHeader
      :eyebrow="t(locale, 'nav.logs')"
      :title="t(locale, 'page.logsTitle')"
      :subtitle="t(locale, 'page.logsSubtitle')"
    />
    <LogFilters />
    <div class="logs-layout">
      <LogList />
      <LogDetailPanel />
    </div>
  </section>
</template>
```

- [ ] **Step 5: Run logs tests and typecheck**

Run: `npm test -- src/components/__tests__/LogFilters.spec.ts src/views/__tests__/app-routing.spec.ts`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/views/LogsView.vue frontend/src/components/logs frontend/src/stores/logs.ts frontend/src/components/__tests__/LogFilters.spec.ts
git commit -m "feat: add logs workspace"
```

### Task 6: Create System Route For Runtime And Maintenance Panels

**Files:**
- Create: `frontend/src/views/SystemView.vue`
- Create: `frontend/src/components/system/SystemStatusPanel.vue`
- Create: `frontend/src/components/system/InterfaceDiscoveryPanel.vue`
- Create: `frontend/src/components/system/ConfigFilePanel.vue`
- Create: `frontend/src/components/system/MaintenancePanel.vue`
- Modify: `frontend/src/stores/app.ts`
- Test: `frontend/src/App.spec.ts`

- [ ] **Step 1: Write the failing system route test**

```ts
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { describe, expect, it } from "vitest";

import SystemView from "../../views/SystemView.vue";
import { useAppStore } from "../../stores/app";

describe("SystemView", () => {
  it("renders runtime and interface discovery panels", () => {
    setActivePinia(createPinia());
    const store = useAppStore();
    store.wans = [{ id: "wan", interface_name: "wan", display_name: "Main WAN" }] as never[];
    const wrapper = mount(SystemView, { global: { plugins: [createPinia()] } });
    expect(wrapper.text()).toContain("wan");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/App.spec.ts`  
Expected: FAIL because the system route and panels are not yet implemented.

- [ ] **Step 3: Add the system route and panels using existing data**

```vue
<!-- frontend/src/views/SystemView.vue -->
<template>
  <section class="route-view route-view--system">
    <PageHeader
      :eyebrow="t(locale, 'nav.system')"
      :title="t(locale, 'page.systemTitle')"
      :subtitle="t(locale, 'page.systemSubtitle')"
    />
    <div class="system-grid">
      <InterfaceDiscoveryPanel />
      <SystemStatusPanel />
      <ConfigFilePanel />
      <MaintenancePanel />
    </div>
  </section>
</template>
```

```ts
// frontend/src/stores/app.ts
getters: {
  discoveredInterfaces(state) {
    return state.wans.map((wan) => ({
      id: wan.id,
      interface_name: wan.interface_name,
      display_name: wan.display_name,
      current_ip: wan.current_ip ?? null,
      running: wan.running,
    }));
  },
}
```

- [ ] **Step 4: Wire placeholder maintenance actions safely**

```vue
<!-- frontend/src/components/system/MaintenancePanel.vue -->
<template>
  <section class="glass-card">
    <button type="button" disabled>
      {{ t(locale, "system.reloadConfig") }}
    </button>
    <button type="button" disabled>
      {{ t(locale, "system.refreshInterfaces") }}
    </button>
  </section>
</template>
```

- [ ] **Step 5: Run tests and build**

Run: `npm test -- src/App.spec.ts src/stores/__tests__/app.spec.ts`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add frontend/src/views/SystemView.vue frontend/src/components/system frontend/src/stores/app.ts frontend/src/App.spec.ts frontend/src/stores/__tests__/app.spec.ts
git commit -m "feat: add system status workspace"
```

### Task 7: Finish Responsive Layout, Routing Polish, And Full Verification

**Files:**
- Modify: `frontend/src/styles.css`
- Modify: `frontend/src/App.vue`
- Modify: `frontend/src/components/AppNavigation.vue`
- Modify: `frontend/src/views/MonitorView.vue`
- Modify: `frontend/src/views/SettingsView.vue`
- Modify: `frontend/src/views/LogsView.vue`
- Modify: `frontend/src/views/SystemView.vue`
- Test: `frontend/src/views/__tests__/app-routing.spec.ts`
- Test: `frontend/src/App.spec.ts`

- [ ] **Step 1: Write the failing responsive-shell assertions**

```ts
import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { describe, expect, it } from "vitest";

import App from "../../App.vue";
import { router } from "../../router";

describe("console shell", () => {
  it("renders the navigation and the active page together", async () => {
    router.push("/logs");
    await router.isReady();

    const wrapper = mount(App, {
      global: {
        plugins: [createPinia(), router],
      },
    });

    expect(wrapper.find(".app-navigation").exists()).toBe(true);
    expect(wrapper.text()).toContain("Logs");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- src/views/__tests__/app-routing.spec.ts src/App.spec.ts`  
Expected: FAIL due to incomplete route-level layout polish and missing active shell copy.

- [ ] **Step 3: Finish layout polish and page consistency**

```css
/* frontend/src/styles.css */
.route-view {
  display: grid;
  gap: 1.25rem;
  min-width: 0;
}

.logs-layout,
.system-grid,
.settings-layout,
.monitor-layout {
  display: grid;
  gap: 1rem;
}

@media (min-width: 901px) {
  .logs-layout {
    grid-template-columns: minmax(0, 1.25fr) minmax(20rem, 0.75fr);
  }

  .settings-layout {
    grid-template-columns: 18rem minmax(0, 1fr);
  }
}
```

```vue
<!-- Ensure every view uses PageHeader and consistent section wrappers -->
<section class="route-view route-view--settings">
  <PageHeader ... />
  <WanSettingsWorkspace />
</section>
```

- [ ] **Step 4: Run full frontend verification**

Run: `npm test`  
Expected: PASS

Run: `npm run typecheck`  
Expected: PASS

Run: `npm run build`  
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add frontend/src/styles.css frontend/src/App.vue frontend/src/components/AppNavigation.vue frontend/src/views/MonitorView.vue frontend/src/views/SettingsView.vue frontend/src/views/LogsView.vue frontend/src/views/SystemView.vue frontend/src/views/__tests__/app-routing.spec.ts frontend/src/App.spec.ts
git commit -m "feat: finish console information architecture"
```

## Self-Review

### Spec coverage

- `监控 / 配置 / 日志 / 系统` 四个分区
  - Covered by Tasks 1, 3, 4, 5, 6.
- 桌面左侧导航与手机底部导航
  - Covered by Tasks 1, 2, and 7.
- 显式路由 `/monitor /settings /logs /system`
  - Covered by Task 1 and verified again in Task 7.
- 监控页聚焦实时状态与快捷恢复
  - Covered by Task 3.
- 配置页拆为 WAN 配置和全局配置
  - Covered by Task 4.
- 日志页支持筛选与详情
  - Covered by Task 5.
- 系统页展示接口发现、服务状态、配置文件、维护动作
  - Covered by Task 6.
- 保持玻璃态与响应式布局
  - Covered by Tasks 2 and 7.
- 保留现有 i18n 行为并扩充新文案
  - Covered by Task 2 and touched again as needed in later tasks.

### Placeholder scan

- No `TODO`, `TBD`, or “similar to previous task” placeholders remain.
- Each code-changing step includes explicit code snippets or contracts.
- Each task includes exact commands and an expected pass/fail condition.

### Type consistency

- Routes use the same path names throughout: `/monitor`, `/settings`, `/logs`, `/system`.
- Shared header component is consistently named `PageHeader.vue`.
- Settings workspace consistently uses `WanSettingsWorkspace.vue` and `GlobalSettingsCard.vue`.
- Logs state consistently lives in `useLogsStore`.

## Notes For Execution

- Preserve the current uncommitted files `Dockerfile`, `backend/src/wan_monitor/app.py`, `backend/tests/test_api.py`, and `frontend/src/components/SystemHeader.vue` if they already contain local fixes; integrate rather than overwrite.
- When implementing route views, prefer reusing the existing drawer/forms instead of rewriting WAN editors from scratch.
- Keep backend APIs unchanged unless the route split reveals a concrete blocker.
