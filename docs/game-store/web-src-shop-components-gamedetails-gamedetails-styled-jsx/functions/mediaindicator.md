# `MediaIndicator`

## 1. Essence

Styles one button that selects a carousel preview.

## 2. Contract

- **Input:** Button props and `$active` boolean.
- **Output:** Styled button element.
- **Side effects:** None beyond the supplied selection handler.

## 3. Under the hood

The active state changes fill and glow; visible keyboard focus receives an outline.

## 4. Potential weak points

The parent must supply `aria-pressed` and a descriptive label for each image.

## Terms

- **Active state:** Whether the represented preview is currently selected.
- **Accessible label:** Text describing a control to assistive technology.
