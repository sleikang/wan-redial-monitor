# Console UI Polish Design

## Goal

Polish the routed frontend console to remove the most visible visual and interaction issues without changing backend APIs, configuration behavior, or the current information architecture.

This increment is intentionally small and focused on four user-reported issues:

1. The oversized page title on the monitor page feels visually overwhelming.
2. The monitor page still behaves like an editing surface, including stale drawer state leaking back from settings.
3. Hover/background effects visually bleed into the left navigation rail.
4. The WAN editor controls and inputs do not match the glassmorphism style of the rest of the app.

## Scope

### In scope

- Reduce route-page title scale so the page header feels balanced.
- Make the monitor page view-only.
- Keep WAN editing exclusively in the settings workspace.
- Prevent monitor-page return navigation from surfacing an editing drawer.
- Fix layout layering so hover glow or route background effects do not overlap the left navigation surface.
- Restyle WAN editor buttons, inputs, textareas, and scrollbars to match the glass-card aesthetic.
- Remove the dedicated top-right close button from the WAN editor.

### Out of scope

- Backend API changes
- Data model or YAML changes
- Navigation structure changes
- New monitor-page CTA such as "Go to Settings"
- Large theme redesign or color-system rewrite

## Design Decisions

### 1. Monitor page becomes read-only

The monitor route should be strictly observational:

- WAN cards on the monitor page no longer render an edit action.
- The monitor page no longer mounts `WanEditorDrawer`.
- Returning from settings to monitor must not carry any visible editor state.

Settings remains the only editing surface for WAN configuration.

This fixes the stale-drawer behavior and also clarifies the product model:

- `Monitor` is for status and live events
- `Settings` is for editing

### 2. Page headers use a calmer title scale

The current large-display heading style is too dominant for a compact control console. The shared route header should shift from hero-style typography to dashboard-style typography:

- Keep eyebrow, title, subtitle, and status pill
- Reduce `h1` size substantially
- Tighten line-height and spacing so the title supports the page instead of overpowering it

The goal is a premium but restrained console header, not a landing-page headline.

### 3. Navigation rail and content effects get stricter layering

The left navigation must remain visually isolated from content hover states and route glow effects.

We will:

- keep navigation on a higher stable stacking layer
- ensure route glow pseudo-elements cannot visually spill across the navigation column
- constrain content-card hover effects so they stay inside the content area

Implementation can use any combination of:

- `z-index` corrections
- `overflow: hidden` / `overflow: clip`
- isolating pseudo-elements within the route content panel
- reducing horizontal spill from decorative glow effects

The acceptance criterion is simple: hovering WAN cards should not paint across the navigation rail.

### 4. WAN editor adopts full glass styling

The WAN editor should visually match the rest of the console:

- Remove the top-right close button
- Keep bottom actions only: `Cancel` and `Save`
- Style both actions as glassmorphism controls, with `Save` more prominent but still consistent
- Convert text and number inputs to glass inputs
- Apply the same treatment to textarea-like controls used for URL lists and pattern lists
- Soften or restyle visible browser scrollbars inside multiline fields so they feel integrated

The editor should feel like a refined settings panel rather than default browser form controls dropped into a glass shell.

## Component Impact

### Expected files

- `frontend/src/components/monitor/MonitorOverview.vue`
  - remove editing UI and drawer usage
- `frontend/src/components/WanCard.vue`
  - support view-only monitor rendering with no edit button
- `frontend/src/components/WanEditorDrawer.vue`
  - remove top close button and refresh button/input/textarea styling
- `frontend/src/styles.css`
  - rebalance header typography and route layering
- `frontend/src/views/MonitorView.vue`
  - keep monitor as status-only route surface

Additional small style-only edits may be needed in shared form components if existing controls are reused there.

## Testing Strategy

Add or update focused frontend tests for:

- monitor route no longer showing WAN edit action
- monitor route no longer mounting the WAN editor drawer
- existing settings editing flow still rendering WAN editor correctly
- route rendering still passes after title/layout polish

Manual verification should also cover:

- monitor page title is visually reduced
- navigation rail no longer shows content glow bleed
- editor controls and scroll areas match the glass style in both light and dark themes

## Risks And Guardrails

- Removing monitor edit UI must not break settings editing.
- Style updates should not reduce input readability in dark mode.
- Decorative clipping fixes must not cut off intentional card shadows inside the main content panel.

## Acceptance Criteria

- The monitor page has no edit button and no editor drawer.
- Returning from settings to monitor never shows editing UI.
- The page title no longer dominates the screen.
- Hovering a WAN card does not visually bleed into the navigation rail.
- WAN editor buttons and form controls use glass-styled visuals consistent with the rest of the console.
- Multiline URL/pattern inputs no longer show a jarring default scrollbar appearance.
