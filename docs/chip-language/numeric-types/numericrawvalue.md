# `numericRawValue`

## 1. Essence

Normalizes an integer to the raw bit pattern of a specified type.

## 2. Contract

- **Input:** A supported type name and integer value.
- **Output:** A non-negative value reduced modulo the type width.
- **Side effects:** None.

## 3. Under the hood

The value is reduced by the type modulus and negative remainders are shifted into the non-negative range. This produces the unsigned bit pattern later consumed by byte encoding.

## 4. Potential weak points

The function expects a supported type and integer-like input; callers should validate both before invoking it. Normalization intentionally wraps values and is not a range check.

## Terms

- **Normalization:** Converting a value to the representation expected by a type.
- **Wraparound:** Returning to the start of the representable bit-pattern range.
