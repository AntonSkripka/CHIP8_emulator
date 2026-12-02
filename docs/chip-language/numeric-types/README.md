# `web/src/compiler/numeric_types.js`

## Responsibility

Defines the supported integer type metadata and common range, normalization, and byte-encoding helpers used by the compiler.

## Functions

- [`isNumericType`](./isnumerictype.md)
- [`numericType`](./numerictype.md)
- [`numericRawValue`](./numericrawvalue.md)
- [`numericValueFits`](./numericvaluefits.md)
- [`encodeNumericBytes`](./encodenumericbytes.md)

## Terms

- **Signed integer:** A fixed-width value whose high bit represents sign.
- **Modulus:** The number of distinct bit patterns available at a given width.
- **Raw value:** The unsigned bit pattern before applying signed interpretation.
