# `toHex`

## 1. Essence

Converts digest bytes to lowercase hexadecimal text.

## 2. Contract

- **Input:** Byte array.
- **Output:** Two lowercase hexadecimal characters per byte.
- **Side effects:** None.

## 3. Under the hood

Each byte is converted with base 16 and left-padded to two characters before joining.

## 4. Potential weak points

The helper assumes byte-like numeric values.

## Terms

- **Hexadecimal:** Base-16 representation.
- **Padding:** Adding leading characters to maintain fixed width.
