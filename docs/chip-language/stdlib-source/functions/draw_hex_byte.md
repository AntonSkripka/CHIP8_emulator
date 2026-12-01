# `graphics.draw_hex_byte`

## 1. Essence

Displays a byte as two hexadecimal digits.

## 2. Contract

- **Input:** `x`, `y`, and one `u8` value.
- **Output:** None.
- **Side effects:** Draws high and low nibbles five pixels apart.

## 3. Under the hood

Shifts the value right by four bits for the high nibble and casts both halves to `u4`, then calls `draw_hex_digit` twice.

## 4. Potential weak points

The fixed five-pixel spacing assumes the built-in glyph width and can overlap if that implementation changes.

## Terms

- **Nibble:** Four bits; one hexadecimal digit.
- **Shift:** Bit movement that exposes a selected part of a value.
