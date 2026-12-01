# `draw`

**Source:** `web/src/ui/memory_map_view.js` · **Declaration:** `draw()`

## Essence

Redraws changed memory cells and markers, with periodic full redraws, while retaining the current program counter, index register and selected address.

## Contract

- **Input:** No arguments.
- **Output:** Returns the value described by the source branches.
- **Side effects:** Draws to canvas and updates the memory snapshot and render-state cache.

## Deep explanation

The method compares a 4096-byte snapshot with the live memory view. Changed addresses are repainted, marker cells are refreshed when PC/I/selection changes, and a full 64×64 redraw occurs after 30 frames or when pan, zoom, or canvas dimensions change. **Snapshot** is the retained copy used to detect changes; **dirty cell** is a location needing repaint.

## Potential weak points

The map scans the memory snapshot to detect changes, so comparison cost remains proportional to 4096 bytes even when only a few cells are repainted.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
