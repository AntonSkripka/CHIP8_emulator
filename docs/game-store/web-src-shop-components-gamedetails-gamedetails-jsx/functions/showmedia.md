# `showMedia`

## 1. Essence

Selects a preview image in the game-details carousel.

## 2. Contract

- **Input:** Requested image index.
- **Output:** None.
- **Side effects:** Updates React state to a wrapped index within the current image list.

## 3. Under the hood

The index is adjusted modulo `imageUrls.length`, so previous/next navigation wraps at either end. React state then rerenders the active image, counter, and indicator.

## 4. Potential weak points

The helper is only called when multiple images are available; an empty list would make modulo calculation invalid.

## Terms

- **Modulo:** Remainder operation used to wrap an index.
- **State update:** Change that schedules a React render.
