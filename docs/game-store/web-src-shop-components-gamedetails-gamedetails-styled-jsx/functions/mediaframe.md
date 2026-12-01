# `MediaFrame`

## 1. Essence

Frames the active preview and positions overlay navigation controls.

## 2. Contract

- **Input:** Preview image or placeholder and optional navigation buttons.
- **Output:** Styled grid container.
- **Side effects:** None.

## 3. Under the hood

Uses relative positioning, clipping, and centered grid placement; height is bounded by the viewport.

## 4. Potential weak points

Oversized media is clipped to the frame's maximum height.

## Terms

- **Viewport:** The visible browser content area.
- **Overlay:** A control positioned over other content.
