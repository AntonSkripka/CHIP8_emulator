# `valueTypeWidth`

## 1. Essence

Returns the byte width used to store a language value.

## 2. Contract

- **Input:** A scalar or string type.
- **Output:** Byte count, or `null` for an unsupported value type.
- **Side effects:** None.

## 3. Under the hood

`bool` occupies one byte, strings use a four-byte reference representation, and numeric types use their type metadata. The returned size guides frame layout and value encoding.

## 4. Potential weak points

Pointer types are not handled by this helper; callers must use the pointer-specific layout rules.

## Terms

- **Byte width:** Number of bytes in the stored representation.
- **Reference:** A value that identifies data stored elsewhere.
