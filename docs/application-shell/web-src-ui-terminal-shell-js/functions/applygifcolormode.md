# `applyGifColorMode`

**Source:** `web/src/ui/terminal_shell.js` · **Declaration:** `applyGifColorMode()`

## Essence

Applies and saves the selected GIF preview color mode.

## Contract

- **Input:** No arguments; reads the pending GIF mode index and its option's `data-gif-color-mode`.
- **Output:** No explicit return value (`undefined`).
- **Side effects:** Updates the active index and root `data-gif-color-mode`; writes `chip8-gif-color-mode` to local storage and refreshes the radio indicators. Storage failures are logged.

## Deep explanation

Copies `selectedGifColorModeIndex` to `activeGifColorModeIndex`, reads the corresponding mode string, and falls back to `theme` if that option is missing. The root attribute lets `themes.css` choose the palette filter or turn the store-image filter off for original colors. The selected value is persisted under `chip8-gif-color-mode`; a write exception does not undo the current in-page setting.

## Potential weak points

The option index, option order, and `data-gif-color-mode` values must remain aligned. If storage is unavailable, the selected appearance still applies for the current page but will not persist across reloads.

## Glossary

- **Root attribute:** A data value attached to the document's top-level HTML element.
- **CSS custom property:** A reusable CSS value that stylesheets can override.
