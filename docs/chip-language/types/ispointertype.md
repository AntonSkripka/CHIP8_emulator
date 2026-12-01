# `isPointerType`

## 1. Essence

Checks whether a type string is a pointer to a supported numeric type.

## 2. Contract

- **Input:** A candidate type.
- **Output:** Boolean.
- **Side effects:** None.

## 3. Under the hood

The predicate requires a string beginning with `*` and validates the suffix using `isNumericType`; pointers to non-numeric types are not accepted.

## 4. Potential weak points

The pointer model is intentionally limited to numeric pointees. Extending it requires matching parser, semantic, and code-generation support.

## Terms

- **Predicate:** A function that answers a true/false question.
- **Suffix:** The part of a name following a prefix.
