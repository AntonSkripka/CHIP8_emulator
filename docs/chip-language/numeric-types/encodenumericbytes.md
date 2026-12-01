# `encodeNumericBytes`

## 1. Essence

Encodes a typed integer as a big-endian byte array, with compact packing for negative `i4`.

## 2. Contract

- **Input:** A supported type name and integer value.
- **Output:** Byte array representing the value in the type's storage width.
- **Side effects:** None.

## 3. Under the hood

The raw bit pattern is computed first, then split most-significant byte first. Negative `i4` values use the high nibble marker `0xF` and the low four-bit payload. **Big-endian** means that the most-significant byte is stored first.

## 4. Potential weak points

The function does not itself enforce the type's value range; callers should use `numericValueFits` where overflow is not intended. The compact `i4` encoding is a target-specific representation.

## Terms

- **Nibble:** A four-bit group.
- **Big-endian:** Byte order with the most-significant byte first.
