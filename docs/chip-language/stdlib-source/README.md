# Bundled CHIP Language standard library

## Responsibility

Provides source-level wrappers for common graphics, input, timer, and string operations, bundled for use by compiler imports.

## Source modules

- `graphics.chip`: `clear`, `draw_sprite`, `draw_hex_digit`, and `draw_hex_byte`.
- `input.chip`: `is_pressed` and `wait_for_key`.
- `timer.chip`: `get_delay`, `set_delay`, `set_sound`, and `wait`.
- `string.chip`: `byte_len`, `equals`, and `copy_to`.

Function details:

- Graphics: [`clear`](./functions/clear.md), [`draw_sprite`](./functions/draw_sprite.md), [`draw_hex_digit`](./functions/draw_hex_digit.md), [`draw_hex_byte`](./functions/draw_hex_byte.md).
- Input: [`is_pressed`](./functions/is_pressed.md), [`wait_for_key`](./functions/wait_for_key.md).
- Timers: [`get_delay`](./functions/get_delay.md), [`set_delay`](./functions/set_delay.md), [`set_sound`](./functions/set_sound.md), [`wait`](./functions/wait.md).
- Strings: [`byte_len`](./functions/byte_len.md), [`equals`](./functions/equals.md), [`copy_to`](./functions/copy_to.md).

The wrappers use the compiler's built-in `screen`, `keypad`, and `timers` modules. Their operations ultimately execute CHIP-8 development-profile instructions; string helpers operate on byte sequences and caller-provided arrays.

## Terms

- **Wrapper:** A function that presents a convenient interface over lower-level operations.
- **Byte sequence:** Ordered numeric values representing text or other data.
- **Built-in module:** Compiler-provided declarations that do not need source-file lookup.
