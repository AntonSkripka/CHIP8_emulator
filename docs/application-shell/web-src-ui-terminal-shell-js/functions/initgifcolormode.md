# `initGifColorMode`

**Source:** `web/src/ui/terminal_shell.js` · **Declaration:** `initGifColorMode()`

## Essence

Restores a valid saved GIF preview color mode.

## Contract

- **Input:** No arguments; reads `chip8-gif-color-mode` from `windowRef.localStorage`.
- **Output:** No explicit return value (`undefined`).
- **Side effects:** Sets the selected and active GIF mode indexes when storage contains `theme` or `original`; logs a warning if storage access throws.

## Deep explanation

The function accepts exactly the stored strings `theme` and `original`, maps them to option indexes 0 and 1, and updates both pending and active indexes. Missing or unknown values leave the initialized default index at 0 (`theme`). It is called during module initialization before the mode is rendered and applied.

## Potential weak points

The mapping assumes the HTML GIF options remain ordered as `theme`, then `original`. Invalid or unavailable storage silently keeps the default; storage exceptions are reported through `console.warn`.

## Glossary

- **Local storage:** Browser storage that keeps small string values between page visits.
- **Index:** A number identifying an item by its position in a list.
