# `numericValueFits`

## 1. Essence

Checks whether an integer lies within a numeric type's representable range.

## 2. Contract

- **Input:** A supported type name and candidate value.
- **Output:** `true` only for an integer within the type's inclusive minimum/maximum.
- **Side effects:** None.

## 3. Under the hood

The helper reads `min` and `max` from the type metadata, then checks integer-ness and both bounds. It distinguishes validation from raw-value normalization, which can wrap.

## 4. Potential weak points

The type name must be valid; unsupported names have no range metadata. Floating-point values and non-integers are rejected even if numerically between the bounds.

## Terms

- **Inclusive bound:** A limit that is itself allowed.
- **Representable range:** Values that fit in a type without overflow.
