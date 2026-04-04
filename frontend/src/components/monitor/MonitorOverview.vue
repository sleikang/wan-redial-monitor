<template>
    <section
        class="monitor-overview"
        aria-label="Monitor overview">
        <div
            v-if="totalPages > 1"
            class="monitor-overview__pager">
            <button
                type="button"
                class="monitor-overview__pager-button"
                :disabled="currentPage === 0"
                :aria-label="t(resolvedLocale, 'system.interfaces.previousPage')"
                @click="currentPage -= 1">
                ‹
            </button>
            <span class="monitor-overview__pager-label">
                {{ t(resolvedLocale, "system.interfaces.page", { page: currentPage + 1, total: totalPages }) }}
            </span>
            <button
                type="button"
                class="monitor-overview__pager-button"
                :disabled="currentPage >= totalPages - 1"
                :aria-label="t(resolvedLocale, 'system.interfaces.nextPage')"
                @click="currentPage += 1">
                ›
            </button>
        </div>

        <div class="monitor-overview__wan-region panel-scroll-y">
            <div class="monitor-overview__grid">
                <WanCard
                    v-for="wan in pagedWans"
                    :key="wan.id"
                    :wan="wan"
                    compact
                    :editable="false" />
            </div>
        </div>

        <div class="monitor-overview__event-region">
            <EventStream
                :items="streamEvents"
                :total-count="eventsTotal"
                compact
                :max-items="streamMaxItems"
                show-all-link />
        </div>
    </section>
</template>

<script setup lang="ts">
    import { storeToRefs } from "pinia";
    import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

    import { t } from "../../i18n";
    import { useAppStore } from "../../stores/app";
    import { useLocaleStore } from "../../stores/locale";
    import EventStream from "../EventStream.vue";
    import WanCard from "../WanCard.vue";

    const PAGE_SIZE = 8;

    const appStore = useAppStore();
    const { events, eventsTotal, wans } = storeToRefs(appStore);
    const localeStore = useLocaleStore();
    const { resolvedLocale } = storeToRefs(localeStore);

    const currentPage = ref(0);
    const isMobileStream = ref(false);
    const totalPages = computed(() => Math.max(Math.ceil(wans.value.length / PAGE_SIZE), 1));
    const pagedWans = computed(() => wans.value.slice(currentPage.value * PAGE_SIZE, (currentPage.value + 1) * PAGE_SIZE));
    const streamEvents = computed(() => events.value);
    const streamMaxItems = computed(() => (isMobileStream.value ? 2 : 4));

    let mobileStreamMediaQuery: MediaQueryList | null = null;

    function syncMobileStreamLayout() {
        isMobileStream.value = mobileStreamMediaQuery?.matches ?? false;
    }

    function handleMobileStreamChange() {
        syncMobileStreamLayout();
    }

    watch(
        () => wans.value.length,
        () => {
            currentPage.value = Math.min(currentPage.value, totalPages.value - 1);
        },
    );

    onMounted(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
            return;
        }

        mobileStreamMediaQuery = window.matchMedia("(max-width: 1180px)");
        syncMobileStreamLayout();
        mobileStreamMediaQuery.addEventListener("change", handleMobileStreamChange);
    });

    onBeforeUnmount(() => {
        mobileStreamMediaQuery?.removeEventListener("change", handleMobileStreamChange);
        mobileStreamMediaQuery = null;
    });
</script>

<style scoped>
    .monitor-overview {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-height: 0;
        height: 100%;
        overflow: visible;
    }

    .monitor-overview__pager {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
    }

    .monitor-overview__pager-button {
        width: 34px;
        height: 34px;
        border: 1px solid color-mix(in srgb, var(--surface-border) 88%, rgba(255, 255, 255, 0.18));
        border-radius: 999px;
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.1)), color-mix(in srgb, var(--surface) 90%, transparent);
        box-shadow:
            inset 0 1px 0 rgba(255, 255, 255, 0.22),
            0 12px 28px rgba(16, 33, 63, 0.08);
        color: var(--text);
        cursor: pointer;
        backdrop-filter: blur(18px) saturate(160%);
    }

    .monitor-overview__pager-button:disabled {
        opacity: 0.45;
        cursor: default;
    }

    .monitor-overview__pager-label {
        color: var(--muted);
        font-size: 0.78rem;
        font-weight: 700;
    }

    .monitor-overview__grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
        align-items: stretch;
        align-content: start;
    }

    .monitor-overview__wan-region {
        flex: 1 1 auto;
        min-height: 0;
        padding-top: 4px;
        padding-right: 4px;
        margin-top: -4px;
    }

    .monitor-overview__event-region {
        flex: 0 0 auto;
        min-height: 0;
    }

    .monitor-overview__grid > * {
        min-width: 0;
    }

    .monitor-overview :deep(.event-stream) {
        min-height: 0;
    }

    @media (max-width: 1260px) {
        .monitor-overview__grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }

    @media (max-width: 1180px) {
        .monitor-overview {
            gap: 12px;
        }

        .monitor-overview__pager {
            gap: 8px;
        }

        .monitor-overview__pager-button {
            width: 30px;
            height: 30px;
        }

        .monitor-overview__pager-label {
            font-size: 0.72rem;
        }

        .monitor-overview__grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 8px;
        }
    }

    @media (max-width: 560px) {
        .monitor-overview {
            gap: 10px;
        }

        .monitor-overview__grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
        }
    }
</style>
