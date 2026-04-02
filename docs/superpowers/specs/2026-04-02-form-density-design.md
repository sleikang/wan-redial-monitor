# Form Density And Alignment Design

## Context

The current console UI already uses glass styling, but the control system is still visually uneven:

- search inputs, text inputs, and glass selects do not share a single height and baseline
- field labels and controls use slightly different spacing rules across pages
- the WAN checks editor mixes short fields, long text areas, and checkbox rows inside one generic grid
- logs filters and editor cards feel looser than the rest of the console and lose alignment at desktop widths

This design focuses on tightening information density and making the form system feel deliberate without changing behavior, APIs, or configuration semantics.

## Goals

- make single-line controls share one consistent height across search, input, and select fields
- tighten card and form spacing so the console feels denser and more aligned
- reorganize WAN checks editing into a mixed-density layout that matches field type
- preserve mobile responsiveness and existing save/update behavior

## Non-Goals

- no backend changes
- no YAML schema changes
- no new monitoring features or validation rules
- no redesign of the overall navigation structure

## Approach Options

### Option 1: Mixed-Density Unified Form System

Use one shared control scale, then reorganize WAN checks into short-field rows, full-width long-field rows, and dedicated toggle rows.

Pros:

- fixes the actual alignment problem instead of only polishing individual controls
- fits the existing dashboard and settings layouts
- keeps long text rules readable while making short fields more compact

Cons:

- touches several form-oriented components at once

Recommended.

### Option 2: High-Density Grid Everywhere

Push most controls into aggressively compact multi-column grids.

Pros:

- maximum information density

Cons:

- long URL and regex fields become awkward
- mobile adaptation gets harder
- checkboxes and control rows still need exceptions, so consistency suffers

### Option 3: Style-Only Cleanup

Only normalize control heights and spacing tokens, without changing field layout structure.

Pros:

- smallest change set

Cons:

- leaves the WAN checks editor structurally messy
- does not solve the current “crowded but still misaligned” feeling

## Design

### 1. Unified Control Scale

All single-line controls will align to one shared visual height and internal rhythm:

- search inputs
- text inputs
- numeric inputs
- glass selects
- footer action buttons where appropriate

The shared scale will align:

- control height
- border radius family
- horizontal padding
- font size and baseline
- focus/hover outline rhythm

`BaseField` remains the framing component for label, hint, error, and control spacing. `GlassSelect` will follow the same vertical sizing contract as `.field-control`.

Textareas remain taller, but they should still align to the same left/right edges and sit on the same vertical spacing system.

### 2. Mixed-Density WAN Checks Layout

The WAN checks editor will stop forcing every field into the same two-column grid. Instead, each check card will use content-aware sections:

- short-field row: compact two-column layout for check type, timeout, mode, allowed status codes
- long-field row: full-width rows for targets, URLs, and regex patterns
- control row: dedicated toggle rows for boolean options like enabled state and IPv4-only
- action row/header: remove and add actions stay separate from field layout

This creates a clearer hierarchy:

1. identify the check
2. configure the small scalar values
3. edit the long rule list or targets
4. toggle auxiliary behavior

For each check type:

- `ping`
  - row 1: check type, timeout
  - row 2: enabled toggle
  - row 3: targets textarea
- `http`
  - row 1: check type, timeout
  - row 2: enabled toggle, allowed status codes
  - row 3: URLs textarea
- `ip_regex`
  - row 1: check type, mode
  - row 2: enabled toggle, IPv4-only toggle
  - row 3: patterns textarea

This keeps comparable controls aligned while removing the current mismatch between toggles, textareas, and short inputs.

### 3. Card Density And Alignment Cleanup

Form-oriented cards and workspaces will adopt a tighter spacing scale:

- header-to-summary spacing reduced slightly
- field groups use a smaller, more regular gap scale
- footer actions align cleanly to the field grid
- section padding is reduced where the current layout feels too airy

The target rhythm is a consistent `12 / 16 / 20` spacing ladder depending on local hierarchy, instead of each component inventing its own gaps.

### 4. Logs Filter Alignment

The logs filter bar will align to the same system:

- search input, two glass selects, and clear button use one control height
- controls share the same vertical baseline
- desktop stays in one tight aligned row
- mobile still collapses to stacked controls cleanly

This keeps the logs workspace visually consistent with the settings and editor forms.

## Components Affected

- `frontend/src/components/ui/BaseField.vue`
- `frontend/src/components/ui/GlassSelect.vue`
- `frontend/src/components/forms/ChecksEditor.vue`
- `frontend/src/components/logs/LogFilters.vue`
- possibly `frontend/src/components/forms/RecoveryEditor.vue` and `frontend/src/components/WanEditorDrawer.vue` for spacing/token alignment only

## Responsiveness

- desktop uses mixed-density alignment with two-column short-field rows
- narrow widths collapse to a single column
- long textareas always stay full-width
- toggle rows remain readable and do not collapse into cramped inline layouts

## Testing

- update existing component tests when structure or selectors change
- verify WAN editor interaction tests still pass
- verify logs filter interaction tests still pass
- run frontend typecheck and production build

## Success Criteria

- single-line search, input, and select controls look like one system
- WAN checks cards feel tighter and visibly more organized
- toggles no longer look awkwardly mixed with text fields
- logs filters align cleanly at desktop widths
- no behavior regressions in editing, filtering, or saving flows
