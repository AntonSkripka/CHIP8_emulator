# `graphics.draw_hex_digit`

## 1. Essence

Draws one hexadecimal glyph at the specified coordinates.

## 2. Contract

- **Input:** `x`, `y`, and a 4-bit digit.
- **Output:** `u8` collision result.
- **Side effects:** Draws the built-in hexadecimal font glyph on the display.

## 3. Under the hood

Forwards coordinates and digit to `screen.draw_hex_digit`, which uses the CHIP-8 font drawing operation.

## 4. Potential weak points

The digit must be in the supported 0–15 range; clipping follows the screen implementation.

## Terms

- **Hexadecimal:** Base-16 number system.
- **Glyph:** Visual shape representing a character.
