# `pointerType`

## 1. Essence

Builds the canonical pointer type name for a numeric pointee type.

## 2. Contract

- **Input:** Numeric type name.
- **Output:** Type name with a `*` prefix.
- **Side effects:** None.

## 3. Under the hood

The helper is a naming convention shared by parser annotations and semantic checks; type validity is checked separately by `isPointerType`.

## 4. Potential weak points

It does not validate its argument, so callers should pass only a supported numeric type.

## Terms

- **Canonical:** A single standard representation used throughout the compiler.
- **Pointee:** The value type referenced by a pointer.
