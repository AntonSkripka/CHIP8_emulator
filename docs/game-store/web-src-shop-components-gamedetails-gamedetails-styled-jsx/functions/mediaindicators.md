# `MediaIndicators`

## 1. Essence

Groups the direct-selection buttons for carousel previews.

## 2. Contract

- **Input:** Indicator buttons and accessible group attributes.
- **Output:** Styled flex group.
- **Side effects:** None.

## 3. Under the hood

Wraps indicators and aligns them to the end of the controls row.

## 4. Potential weak points

The group does not manage selection state; parent handlers must keep each indicator synchronized.

## Terms

- **Group role:** Accessibility semantics for related controls.
- **Selection state:** Which carousel item is active.
