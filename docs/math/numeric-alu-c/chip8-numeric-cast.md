# `chip8_numeric_cast`

## 1. Essence

Converts a register value between supported numeric widths and signedness.

## 2. Contract

- **Input:** CPU state and payload encoding source/target types; source bytes start at `V4`, destination at `V0`.
- **Output:** `true` for a supported cast; `false` for an invalid descriptor.
- **Side effects:** Reads the source register bytes and writes converted bytes to the destination registers.

## 3. Under the hood

The function decodes source and target numeric types, reconstructs the source from little-endian registers, interprets it with the source signedness, and writes the target-width value to little-endian destination registers. Narrowing masks high bits; widening preserves the numeric value through sign/zero interpretation.

## 4. Potential weak points

Narrowing conversions can lose high bits, and unsigned-to-signed conversions need a defined representation. Invalid type/reserved-bit encodings return `false`; this helper does not raise a CPU fault.

## Terms

- **Cast:** An explicit conversion between value types.
- **Narrowing:** Conversion to a type with fewer bits.
- **Extension:** Conversion to a wider type.
