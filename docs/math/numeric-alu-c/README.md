# `src/numeric_alu.c` — Source file

## Responsibility

Decodes typed arithmetic and cast operands, reads multi-byte values from CHIP-8 registers, applies the requested operation, and writes the result back in the selected width.

## Functions

- [`chip8_numeric_alu`](./chip8-numeric-alu.md)
- [`chip8_numeric_cast`](./chip8-numeric-cast.md)

## Terms

- **Signed value:** A number whose top bit represents a negative sign.
- **Width:** Number of bits used to store and interpret a number.
- **Runtime fault:** An error state recorded by the emulator to stop invalid execution.
