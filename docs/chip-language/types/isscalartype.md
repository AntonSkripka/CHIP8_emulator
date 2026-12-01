# `isScalarType`

## 1. Essence

Checks whether a type is a numeric type or `bool`.

## 2. Contract

- **Input:** Candidate type name.
- **Output:** Boolean.
- **Side effects:** None.

## 3. Under the hood

The predicate combines the numeric type table lookup with the built-in boolean type check.

## 4. Potential weak points

Strings and pointers are deliberately excluded; use the broader value-type predicate where appropriate.

## Terms

- **Scalar:** A single non-aggregate value.
- **Boolean:** A true/false value.
