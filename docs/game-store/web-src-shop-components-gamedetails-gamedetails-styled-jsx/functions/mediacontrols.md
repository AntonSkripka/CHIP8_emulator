# `MediaControls`

## 1. Essence

Lays out the carousel counter and preview-selection indicators.

## 2. Contract

- **Input:** Counter and indicator-group children.
- **Output:** Styled flex container.
- **Side effects:** None.

## 3. Under the hood

Aligns controls at opposite ends, wraps indicators when necessary, and forms a shared lower border with the preview frame.

## 4. Potential weak points

Narrow layouts may wrap the indicators; callers should keep labels and focus behavior usable.

## Terms

- **Flex layout:** One-dimensional layout controlled by alignment and spacing.
- **Indicator:** A control showing or selecting an item position.
