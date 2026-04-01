import { createRouter, createWebHistory } from "vue-router";

import LogsView from "./views/LogsView.vue";
import MonitorView from "./views/MonitorView.vue";
import SettingsView from "./views/SettingsView.vue";
import SystemView from "./views/SystemView.vue";

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: "/",
      redirect: "/monitor",
    },
    {
      path: "/monitor",
      name: "monitor",
      component: MonitorView,
    },
    {
      path: "/settings",
      name: "settings",
      component: SettingsView,
    },
    {
      path: "/logs",
      name: "logs",
      component: LogsView,
    },
    {
      path: "/system",
      name: "system",
      component: SystemView,
    },
  ],
});
