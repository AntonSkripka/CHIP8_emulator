# `handleSettingsKey`

**Source:** `web/src/ui/terminal_shell.js` · **Declaration:** `handleSettingsKey(event)`

## Essence

Handles keyboard selection for the interface theme and GIF preview color mode.

## Contract

- **Input:** A keyboard `event`; `ArrowUp`/`ArrowDown` select a theme, `ArrowLeft`/`ArrowRight` select a GIF color mode, and Enter, number keys, or Escape apply or leave settings.
- **Output:** No explicit return value (`undefined`).
- **Side effects:** Prevents default key behavior for handled keys; updates selection/focus, applies settings and persists GIF color mode when requested, or switches to the home screen.

## Deep explanation

Up/down wrap the pending selection across `THEMES`; left/right wrap the GIF mode selection across `gifColorOptions`. Enter applies both pending settings. Keys 1–4 select and immediately apply a theme; 5 and 6 immediately apply theme-palette and original GIF colors respectively. Escape prevents default and returns home. Selection and application are separate for arrow-key changes, so moving between options alone does not save/apply the new value.

## Potential weak points

The numeric theme shortcuts are explicitly limited to 1–4, while 5–6 map the two GIF modes by position. If the HTML option order or number of GIF options changes, update these shortcuts and the radio controls together.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
