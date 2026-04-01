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

  it("redirects the root route to monitor", () => {
    mount(App, {
      global: {
        plugins: [createPinia(), router],
      },
    });

    expect(router.currentRoute.value.path).toBe("/monitor");
  });
});
