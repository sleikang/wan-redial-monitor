# Console UI Glass Controls Design

## Goal

Polish the remaining control-level visual inconsistencies in the frontend console without changing interaction logic or data flow.

This increment is limited to three issues:

1. The WAN editor footer buttons still do not feel fully glass-styled.
2. Select controls still look like default browser controls instead of integrated glass controls.
3. The logs search placeholder text is too low-contrast in dark mode and is hard to read.

## Scope

### In scope

- Refine the footer `Cancel` / `Save` buttons in the WAN editor so both clearly match the glass UI language.
- Apply a stronger, consistent glass style to all `.field-control` select elements.
- Improve placeholder contrast for search-style controls, especially on the logs page.

### Out of scope

- Any behavior or validation change
- Drawer layout changes
- New components or new form flows
- Backend or store changes

## Design Decisions

### 1. Footer buttons become true glass controls

The current footer buttons are close, but still read as ordinary buttons. They should become more obviously integrated with the glass surface:

- stronger layered highlights
- clearer translucent background treatment
- more refined border and inner sheen
- better contrast between secondary and primary while keeping both in the same visual family

### 2. Select controls get the same visual weight as text inputs

All dropdowns should use the same glass surface treatment as text inputs:

- translucent layered background
- subtle inner highlight
- custom arrow treatment
- consistent hover and focus states

The goal is that selects no longer look like browser-default widgets dropped into the drawer.

### 3. Placeholder text becomes readable

Placeholder text must remain clearly legible in dark mode. The current logs search placeholder is too muted and blends into the field.

We will increase placeholder contrast while still keeping it visually secondary to actual user-entered text.

## Expected Files

- `frontend/src/components/ui/BaseField.vue`
- `frontend/src/components/WanEditorDrawer.vue`
- `frontend/src/components/forms/ChecksEditor.vue`
- `frontend/src/components/forms/RecoveryEditor.vue`
- `frontend/src/components/__tests__/WanEditorDrawer.spec.ts`

## Testing Strategy

- Keep existing WAN editor tests green
- Add a focused assertion that select controls and footer buttons still render under the updated drawer contract if needed
- Run full frontend verification after the polish

## Acceptance Criteria

- WAN editor footer buttons visually read as glass controls.
- Select dropdowns across the editor use a unified glass style.
- Logs search placeholder text is clearly readable in dark mode.
- No behavior changes are introduced.
