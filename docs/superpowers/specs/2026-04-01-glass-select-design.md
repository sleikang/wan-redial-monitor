# Glass Select Design

## Goal

Replace the remaining visually inconsistent native dropdowns with a reusable custom glass-style select component and align the WAN editor footer buttons with the global settings button language.

## Scope

### In scope

- Create one reusable custom `GlassSelect` component.
- Replace native `select` usage in:
  - WAN editor checks section
  - WAN editor recovery section
  - logs filter controls
- Align WAN editor footer buttons to the same visual style used by the global settings footer.

### Out of scope

- Backend or store changes
- New filtering or editing behavior
- Full form-system rewrite
- Mobile full-screen picker behavior

## Design Decisions

### 1. Use a reusable custom select component

Native browser `select` controls are the source of the white dropdown menu shown in the screenshots. Styling the collapsed control alone is not enough because the expanded menu remains browser-owned.

We will introduce a reusable `GlassSelect` component with:

- glass collapsed control
- custom glass floating list
- custom selected/hover/open states
- basic keyboard support

This fixes both the collapsed control and the expanded menu in one place.

### 2. Keep interaction behavior simple

The component should behave like a lightweight form primitive, not a complex command palette.

Supported behavior:

- click to open/close
- click option to select
- close on outside click
- `Esc` closes
- arrow keys move highlighted option
- `Enter` confirms highlighted option

Selection should update immediately so existing form behavior stays unchanged.

### 3. First rollout only replaces high-friction dropdowns

Initial replacement targets:

- check type selector
- IP regex mode selector
- recovery action type selector
- logs outcome filter
- logs event type filter

This keeps the change small and focused.

### 4. WAN editor footer buttons should match global settings

The WAN editor footer buttons should use the same visual language as the global settings card footer:

- same border radius
- same fill and contrast relationship
- same visual hierarchy between secondary and primary actions

We should not maintain two subtly different button systems for adjacent settings surfaces.

## Expected Files

- `frontend/src/components/ui/GlassSelect.vue`
- `frontend/src/components/forms/ChecksEditor.vue`
- `frontend/src/components/forms/RecoveryEditor.vue`
- `frontend/src/components/logs/LogFilters.vue`
- `frontend/src/components/WanEditorDrawer.vue`
- `frontend/src/components/settings/GlobalSettingsCard.vue`
- related focused tests as needed

## Testing Strategy

- Add focused tests for `GlassSelect` open/select behavior.
- Keep WAN editor tests green.
- Keep logs route/filter tests green.
- Run full frontend verification after integration.

## Acceptance Criteria

- No targeted dropdown still uses a native browser-expanded white menu.
- Dropdowns in WAN editing and logs filters share the same glass visual language.
- WAN editor footer buttons visually match global settings footer buttons.
- Existing editing and filtering behavior remains unchanged.
