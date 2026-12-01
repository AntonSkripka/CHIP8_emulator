# `input.is_pressed`

## 1. Essence

Checks whether a CHIP-8 keypad key is currently pressed.

## 2. Contract

- **Input:** Key index `u4`.
- **Output:** `bool`.
- **Side effects:** Reads keypad state.

## 3. Under the hood

Forwards to the built-in `keypad.is_pressed` operation, which queries one of the 16 CHIP-8 keys.

## 4. Potential weak points

The key index must be within 0–15; state may change between calls.

## Terms

- **Keypad state:** Current pressed/released values for keys.
- **Boolean:** True/false result.
