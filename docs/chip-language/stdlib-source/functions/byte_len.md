# `string.byte_len`

## 1. Essence

Returns the byte length of a string.

## 2. Contract

- **Input:** A CHIP Language string.
- **Output:** Length as `u16`.
- **Side effects:** None.

## 3. Under the hood

Delegates to the language `len` operation, which counts stored bytes rather than Unicode code points.

## 4. Potential weak points

UTF-8 characters may occupy multiple bytes, so this is not a count of visible characters.

## Terms

- **Byte length:** Number of bytes in the encoded sequence.
- **UTF-8:** Variable-width text encoding.
