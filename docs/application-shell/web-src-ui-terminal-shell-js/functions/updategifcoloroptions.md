# `updateGifColorOptions`

**Source:** `web/src/ui/terminal_shell.js` · **Declaration:** `updateGifColorOptions()`

## Essence

Refreshes the visible state of GIF color radio options.

## Contract

- **Input:** No arguments; reads `selectedGifColorModeIndex`, `activeGifColorModeIndex`, and `gifColorOptions`.
- **Output:** No explicit return value (`undefined`).
- **Side effects:** Updates each option's `aria-checked`, `is-selected`/`is-active` classes, and `.theme-cursor` text.

## Deep explanation

For each button, the function distinguishes the pending keyboard selection from the currently applied mode. The active option receives `aria-checked="true"` and `is-active`; the selected option receives `is-selected` and a `>` cursor. This preserves the distinction between navigating options and applying them.

## Potential weak points

Every option must contain a `.theme-cursor` element. The HTML options, their data values, and the two state indexes must stay in sync.

## Glossary

- **ARIA:** HTML attributes that communicate control roles and states to assistive technology.
- **CSS class:** A named style/state marker attached to an element.
