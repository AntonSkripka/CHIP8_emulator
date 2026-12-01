# `redrawMarkerCells`

## 1. Essence

Repaints only memory cells whose PC/I/selection marker state changed.

## 2. Contract

- **Input:** Memory view, PC, I register, and cell size.
- **Output:** None.
- **Side effects:** Erases and redraws tracked marker cells on the canvas.

## 3. Under the hood

The method unions previous and current marker addresses, redraws affected cells from the memory snapshot, and updates marker tracking to avoid a full-map redraw.

## 4. Potential weak points

The dirty-address tracking must include both old and new marker locations to remove stale highlights.

## Terms

- **Dirty address:** Address requiring repaint.
- **Snapshot:** Cached copy used to render the current byte value.
