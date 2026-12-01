# `refresh`

**Source:** `web/src/ui/disk_ui.js` · **Declaration:** `refresh()`

## Essence

Rebuilds disk statistics and file-list DOM, then verifies each listed file before enabling actions.

## Contract

- **Input:** No arguments.
- **Output:** Returns the value described by the source branches.
- **Side effects:** Replaces file-list DOM, installs per-file listeners, starts integrity checks, and updates status, run, and restore controls; it does not mutate disk contents.

## Deep explanation

Each row starts with run disabled and restore hidden, then asynchronously calls `verifyFileIntegrity`. The result updates its label, corruption styling, and controls; restoration is available only with a trusted catalogue slug and callback. A monotonically increasing refresh version prevents stale asynchronous checks from changing a later render.

## Potential weak points

Each refresh rebuilds every row and starts per-file checks, so frequent refreshes repeat DOM work and integrity verification.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
