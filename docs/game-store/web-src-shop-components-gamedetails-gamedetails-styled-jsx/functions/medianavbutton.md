# `MediaNavButton`

## 1. Essence

Styles the previous/next buttons over a preview image.

## 2. Contract

- **Input:** Button props and `$side` set to `left` or `right`.
- **Output:** Styled button element.
- **Side effects:** None beyond the supplied click handler.

## 3. Under the hood

Positions the button at the selected frame edge and provides hover/focus-visible styling.

## 4. Potential weak points

Callers must supply accessible labels and navigation behavior.

## Terms

- **Focus-visible:** Keyboard-focused visual state.
- **Transient prop:** Styling-only property not forwarded as a normal DOM attribute.
