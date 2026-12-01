# `string.copy_to`

## 1. Essence

Copies a string's bytes into a caller-provided mutable byte array.

## 2. Contract

- **Input:** Source string and mutable `u8[]` destination.
- **Output:** `false` if capacity is too small; otherwise `true`.
- **Side effects:** Writes exactly the string's byte length to the destination; does not append a terminator.

## 3. Under the hood

The helper compares array length with string byte length before copying indexed bytes, so insufficient capacity returns without partial writes.

## 4. Potential weak points

No NUL terminator is added and the destination tail is left unchanged; callers must retain the returned length or clear unused bytes.

## Terms

- **Mutable array:** Array whose elements may be written.
- **Terminator:** Special byte marking the end of a string.
