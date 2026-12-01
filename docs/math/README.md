# Math Operations

## Purpose

Implements the legacy multiply/divide/remainder extensions and the `chip8-dev` numeric ALU/cast extensions over CHIP-8 registers.

## Operation and data flow

`chip8.c` decodes the project's arithmetic extension opcodes and calls the corresponding helper. The legacy helpers operate on byte registers, while `numeric_alu.c` implements signed/unsigned widths from 4 to 32 bits and explicit casts using encoded operand descriptors. Division and remainder by zero set a development runtime fault instead of producing a result. The numeric extension is available in the `chip8-dev` profile; normal CHIP-8 instructions remain unchanged.

## Source files

- [`src/math_core.c`](./math-core-c/README.md) — Implements three register arithmetic helpers and accesses the shared runtime instance.
- [`src/math_core.h`](./math-core-h/README.md) — Declares the arithmetic helper API and includes the CHIP-8 state type definitions.
- [`src/numeric_alu.c`](./numeric-alu-c/README.md) — Executes typed numeric arithmetic and casts.
- [`src/numeric_alu.h`](./numeric-alu-h/README.md) — Declares the typed numeric ALU API.

## Terminology

- **Register:** One byte of working state in the emulated CPU.
- **Remainder:** What remains after integer division.
- **Development mode:** A runtime mode in which selected invalid operations set a fault.
- **Numeric type:** A value width and signedness used to interpret register bytes.
- **Cast:** An explicit conversion from one numeric representation to another.
