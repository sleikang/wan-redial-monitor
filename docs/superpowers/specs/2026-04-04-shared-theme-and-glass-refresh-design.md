# Shared Theme Mode, Light Glass Refresh, And Mobile WAN Flash Design

## Goal

Add three operator-facing improvements and one visual-stability improvement:

1. Introduce a global `theme_mode` setting that behaves like `locale_mode`, is persisted in backend config, and applies consistently across every device that opens the console.
2. Rebuild the light theme glassmorphism layer so the interface matches the provided reference direction: soft bright glass panels, clearer card hierarchy, stronger blur/highlight separation, and less washed-out white.
3. Remove the residual translucent gray backing that still appears behind nested cards and scroll regions in system, logs, and settings pages.
4. Eliminate the mobile flashing artifact that appears when the user enters WAN editing and then navigates away, or switches WANs from the WAN tab selector.

This work must preserve the existing information architecture and interaction model that the user has already refined across monitoring, settings, logs, and system pages.

## Context

The current console has an established layout and navigation model:

- a shared shell with a glass navigation rail or mobile bottom nav
- four main route views: monitor, settings, logs, and system
- nested functional cards inside each route
- a global config model that already persists `locale_mode`

Recent UI refinements improved mobile density and internal scrolling, but they also revealed four problems:

1. The light theme lost visual hierarchy. Outer route cards, inner content cards, and controls are too similar in tone and opacity, so the page reads as flat and foggy.
2. Several pages still show a translucent gray backing between inner cards and the route background. The problem is visible on:
   - system page four-card layout
   - logs page three-panel layout
   - settings page global configuration scroll area
3. The light theme background and panel effects produce faint striping or banding in large bright surfaces.
4. On mobile, entering WAN editing and then switching routes or switching WANs causes a short gray block flash. Staying on global settings does not reproduce the issue, which strongly indicates the issue is tied to the WAN tab’s current menu/rendering path rather than route navigation in general.

The current codebase also already has a precedent for globally shared UI preferences:

- `locale_mode` exists in backend config
- frontend loads it via `fetchConfig`
- frontend updates the active locale store when config is loaded
- global settings form edits and saves it through the normal config payload

That same pattern is the right model for theme selection.

## Options Considered

### Option A: Keep the current visual structure and only tweak opacity values

Change a few alpha values and shadow strengths while keeping the existing token strategy mostly intact.

Pros:

- smallest diff
- fastest to land

Cons:

- does not address the real hierarchy problem
- keeps the current mixed panel model that produces gray backing artifacts
- likely leaves light-theme striping and mobile flash behavior partially unresolved

### Option B: Rebuild the visual system around shared glass tokens while preserving layout and component structure

Define a clearer glass token hierarchy for:

- page background
- outer route shell
- inner functional cards
- controls and list items

Then apply those tokens consistently across route shells, nested cards, and controls, while separately fixing WAN-tab flashing and adding `theme_mode`.

Pros:

- solves hierarchy at the correct abstraction layer
- limits code churn by preserving layout/component boundaries
- gives a clean way to support system/light/dark theme switching
- lets flashing and nested gray-backing issues be fixed without another layout redesign

Cons:

- touches many shared components and style primitives
- requires careful verification across desktop and mobile

### Option C: Create a separate “reference light theme” stylesheet while leaving dark theme and component styles mostly as-is

Pros:

- can visually mimic the reference quickly

Cons:

- creates duplicated styling logic
- increases long-term maintenance cost
- makes shared tokens and future polish harder
- does not naturally solve the mobile flashing problem

## Recommendation

Use Option B.

The correct boundary is to keep the existing layout and interaction structure, but rebuild the styling hierarchy around stronger shared glass tokens and cleaner nested surfaces. Pair that with a data-model addition for `theme_mode` and a targeted WAN-tab interaction fix for the mobile flash.

This approach is the best fit for the user’s request because it:

- preserves the behavior they already refined
- improves the light theme holistically rather than patching isolated screens
- allows shared global theme control across all devices
- fixes the mobile flicker at its actual rendering boundary

## Design

### 1. Add Shared `theme_mode` To The Global Config Model

Extend the global config contract with:

- `theme_mode: "auto" | "light" | "dark"`

Behavior:

- `auto` follows system `prefers-color-scheme`
- `light` forces light appearance
- `dark` forces dark appearance

Persistence and flow:

- backend config normalization must default missing `theme_mode` to `"auto"`
- `/api/config` payloads must include it
- frontend config types and stores must include it
- global settings form must expose it beside language using the same save/reset lifecycle as `locale_mode`
- after config load, the active theme store or application theme controller must apply the resolved theme immediately

Compatibility rule:

- older config files missing `theme_mode` must still load successfully
- normalization must preserve existing values for all other global fields

### 2. Separate Theme Resolution From Locale Resolution

Locale and theme are both global preferences, but they solve different problems and should not be coupled.

Introduce a dedicated frontend theme state that:

- reads the configured `theme_mode`
- listens to system theme when mode is `auto`
- exposes a resolved theme to the application shell
- updates the document-level theme attribute or class used by CSS variables

The resolved theme should be applied before route rendering settles so route switches do not repaint through an incorrect intermediate theme.

### 3. Rebuild The Light Theme With Four Explicit Surface Levels

The new light theme should keep the user’s chosen direction:

- outer and inner surfaces both remain soft and bright
- hierarchy comes from stronger blur, highlight, and border treatment rather than thick white blocks

The design should define four levels:

1. **Background layer**
   - calmer blue-white gradient
   - fewer competing radial accents
   - reduced chances of visible banding/striping

2. **Shell layer**
   - navigation rail and route shell use a soft frosted background with subtle tint
   - shell establishes global framing but does not overpower inner cards

3. **Section card layer**
   - nested functional cards inside route shells are slightly more luminous and more sharply edged than the shell
   - examples: event stream, global settings card, logs filter panel, system quadrant cards

4. **Control layer**
   - inputs, selects, list rows, and sub-cards are slightly brighter still
   - shadows become shorter and cleaner so controls feel lifted without turning muddy

In the light theme, hierarchy should come from:

- stronger top-edge highlight
- crisper borders
- reduced but cleaner shadow depth
- subtle tint differences between shell, section card, and control

Hierarchy should **not** come from:

- adding more gray overlays
- large low-contrast fog layers
- deep blue glows under every surface

### 4. Remove Nested Gray Backing Surfaces

The visible “transparent gray background” problem is caused by nested containers that still carry their own semi-opaque backing even though the parent route card already supplies a glass surface.

The new rule:

- only true cards get a glass background
- structural grid/scroll wrappers should be transparent unless they are intentionally rendered as cards

Implications:

- system page inner layout wrappers must stop painting an extra fog layer behind the four functional cards
- logs page three-panel area must not add a secondary translucent field behind the panels
- settings page scrollable configuration area should be a transparent content container inside the card, not a second backdrop-painted slab

This should make the card boundaries feel more deliberate and remove the current washed gray banding between panels.

### 5. Reduce Light-Theme Striping And Banding

The current light theme shows noticeable striping because multiple broad translucent gradients and blurred accents overlap across very large bright surfaces.

Mitigation:

- reduce the number of large overlapping radial glows in light mode
- disable or substantially weaken the route-shell decorative glow in light mode
- use flatter, cleaner gradient ramps for page and route backgrounds
- avoid stacking multiple semitransparent gradients on top of each other for routine panels

Dark mode may keep stronger atmospheric effects; light mode should favor cleanliness and edge definition.

### 6. Fix The Mobile WAN Flash At The Rendering Boundary

The flashing artifact appears only after entering WAN editing, then navigating away or switching WANs. That means the bug is tied to the WAN-tab path rather than generic routing.

Current likely contributors:

- WAN tab state introduces an extra open/closed menu layer
- WAN editing area and menu both use expensive backdrop-filter surfaces
- route switches occur while the WAN menu or heavy translucent subtree is still mounted

The fix should follow these rules:

- closing or leaving WAN editing must synchronously close any WAN-selection menu before route transition proceeds
- the WAN selector should remain structurally stable instead of swapping between fundamentally different interactive components
- scroll containers in WAN editing should remain transparent structural wrappers, not extra filtered surfaces
- mobile route changes should not leave a temporarily mounted filtered rectangle behind

If needed, menu visibility and route/tab transitions should be coordinated so the menu closes first and only then allows the page change to visually settle.

### 7. Keep The Existing WAN Editing UX Contract

The user has already clarified the intended WAN tab behavior:

- if no WAN exists, WAN remains disabled on both desktop and mobile
- if WANs exist, clicking WAN from another tab enters WAN editing
- once on WAN editing, clicking WAN again opens the WAN selector
- switching WANs should happen in place without layout jumpiness

That contract stays unchanged. Only the rendering implementation changes.

### 8. Testing Strategy

Verification must cover both behavior and visual stability.

Config and data flow:

- confirm missing `theme_mode` normalizes to `auto`
- confirm saving global settings persists `theme_mode`
- confirm reloading another client resolves to the saved theme

Light theme appearance:

- desktop checks for monitor, settings, logs, and system pages
- verify shell, section cards, and controls read as distinct layers
- verify no large gray backing fields remain between nested cards
- verify no obvious striping remains in the light background

Mobile interaction:

- enter WAN editing, then switch to logs and system
- switch WANs repeatedly from the WAN tab selector
- confirm no gray flash block or layout jump appears

Regression:

- dark mode retains usable contrast
- existing route heights and scrolling remain intact
- logs infinite scroll still functions
- monitor cards remain two-up on mobile where previously requested

## Scope Guardrails

This work intentionally does **not** include:

- changing information architecture
- redesigning page content order
- replacing the current glass design language with a flat or skeuomorphic theme
- introducing per-device theme overrides
- rewriting route navigation behavior unrelated to the WAN flashing issue

## Open Decisions Resolved With The User

These requirements are now explicit and should be treated as fixed:

- theme selection is shared across devices like language
- theme selection lives in backend global config
- light theme should follow the softer layered-glass direction, not a heavy white-card style
- hierarchy should come from stronger glass treatment and cleaner layering
- mobile WAN flash must be fixed without changing the intended WAN editing interaction contract
