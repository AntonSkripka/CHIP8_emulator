# `applySelectedTheme`

**Source:** `web/src/ui/terminal_shell.js` · **Declaration:** `applySelectedTheme()`

## Essence

Applies the selected interface palette and synchronizes both settings groups.

## Contract

- **Input:** No arguments.
- **Output:** No explicit return value (`undefined`).
- **Side effects:** Updates the active theme index, calls `ThemeManager.setTheme()` (which updates the root theme and persists it), and refreshes theme and GIF option states.

## Deep explanation

Copies `selectedThemeIndex` into `activeThemeIndex`, applies the corresponding name through `themeManager.setTheme()`, then calls `updateThemeOptions()` and `updateGifColorOptions()`. Updating the GIF controls here keeps both radio groups' active/focused indicators synchronized; it does not change or persist the GIF color mode.

## Potential weak points

The function assumes the selected index still maps to an entry in `THEMES`. GIF color mode is not applied here; callers that want to commit both pending settings must also call `applyGifColorMode()`.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
