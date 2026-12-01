# `selectGifColorMode`

**Source:** `web/src/ui/terminal_shell.js` · **Declaration:** `selectGifColorMode(index)`

## Essence

Selects and focuses a GIF preview color option.

## Contract

- **Input:** `index`, the zero-based position in `gifColorOptions`.
- **Output:** No explicit return value (`undefined`).
- **Side effects:** For an in-range index, changes the pending selection, refreshes the radio indicators, and focuses the selected option; an invalid index is ignored.

## Deep explanation

The range check uses the current number of queried `[data-gif-color-mode]` buttons. A valid selection is stored in `selectedGifColorModeIndex`, then `updateGifColorOptions()` renders focused versus active state and the option receives DOM focus. This does not apply or persist the mode; callers do that separately.

## Potential weak points

The function silently ignores invalid indexes. Keyboard shortcuts and the stored mode-to-index mapping depend on the HTML option order.

## Glossary

- **DOM focus:** The element that receives keyboard input.
- **Radio option:** One selectable choice in a group where one value is active.
