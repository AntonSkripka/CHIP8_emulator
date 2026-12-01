# `MediaImage`

## 1. Essence

Displays the active game preview within the carousel frame.

## 2. Contract

- **Input:** Standard image props and a source URL.
- **Output:** Styled image element.
- **Side effects:** Browser loads the referenced image.

## 3. Under the hood

Scales the image to the container while preserving aspect ratio, uses pixelated rendering, and applies the shop image filter.

## 4. Potential weak points

The component does not validate image URLs or handle loading errors itself.

## Terms

- **Aspect ratio:** Proportion between image width and height.
- **Image filter:** Theme-controlled visual effect.
