# `MediaCarousel`

## 1. Essence

Provides the semantic, full-width container for game preview media.

## 2. Contract

- **Input:** React children and accessible section attributes.
- **Output:** Styled section element.
- **Side effects:** None.

## 3. Under the hood

Sets the carousel width to its parent and groups the frame and controls for assistive technology.

## 4. Potential weak points

The component provides layout only; index management and navigation belong to `GameDetails`.

## Terms

- **Semantic section:** HTML grouping element with a descriptive role.
- **Carousel:** A control for browsing multiple media items.
