# `graphics.draw_sprite`

## 1. Essence

Draws a byte-array sprite at the requested display coordinates.

## 2. Contract

- **Input:** `x`, `y`, sprite byte array, and 4-bit height.
- **Output:** `u8` collision result from the screen operation.
- **Side effects:** Changes display pixels through the built-in `screen` module.

## 3. Under the hood

The wrapper forwards the array reference and dimensions to `screen.draw_sprite`; the runtime handles CHIP-8 sprite drawing and collision reporting.

## 4. Potential weak points

The caller must provide enough bytes for the requested height and valid runtime array bounds.

## Terms

- **Sprite:** Byte rows describing pixels.
- **Collision flag:** Result indicating that drawing erased an existing lit pixel.
