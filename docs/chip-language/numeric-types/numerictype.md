# `numericType`

## 1. Essence

Returns the metadata record for a supported integer type.

## 2. Contract

- **Input:** A type name.
- **Output:** Its frozen metadata object, or `null` when the name is unsupported.
- **Side effects:** None.

## 3. Under the hood

Metadata includes type code, width in bits and bytes, signedness, minimum/maximum values, and modulus. Other compiler stages use this record to validate casts, encode constants, and determine storage size.

## 4. Potential weak points

Callers must handle `null`; passing an unsupported name to helpers that expect metadata can otherwise fail during property access.

## Terms

- **Type code:** Numeric identifier used in encoded instructions.
- **Width:** Number of bits used by the type.
- **Modulus:** Number of available bit patterns.
