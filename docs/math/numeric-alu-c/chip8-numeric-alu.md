# `chip8_numeric_alu`

## 1. Essence

Performs one typed arithmetic or bitwise operation on CHIP-8 register values.

## 2. Contract

- **Input:** CPU state and an encoded operation/operand descriptor.
- **Output:** `true` when the descriptor is recognized and the operation is performed; `false` for an invalid encoding.
- **Side effects:** Reads operand bytes from registers, writes result bytes to the destination register range, and records a runtime fault on division/remainder by zero or invalid runtime data.

## 3. Under the hood

The payload specifies type and operation; operands use fixed register ranges (`V0...` and `V4...`) and results start at `V0`. Multi-byte register values are little-endian. Comparisons write a boolean to `V0` and clear `V1`–`V3`; other results are masked to the selected width. Signedness determines relational comparisons and right-shift behavior. **Little-endian** means the least-significant byte is stored first.

## 4. Potential weak points

An invalid operation/type encoding returns `false`; division and remainder by zero set the CPU fault and return `true` to indicate the instruction was recognized. The emulated width is narrower than host integer width, so result truncation and signed interpretation must remain deliberate.

## Terms

- **Signedness:** Whether the top bit contributes a negative sign.
- **Descriptor:** Encoded fields describing the operation and its operands.
- **Truncation:** Discarding bits that do not fit the result width.
