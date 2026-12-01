# `fat_update_entry_checksum`

## 1. Essence

Refreshes the integrity checksum stored in a directory entry.

## 2. Contract

- **Input:** Mutable directory-entry pointer.
- **Output:** None; a null pointer is ignored.
- **Side effects:** Clears the checksum field, computes CRC-32 across the packed entry, and stores the result.

## 3. Under the hood

The checksum field is zeroed before hashing so the previous checksum does not contribute to its own calculation.

## 4. Potential weak points

Callers must invoke this after changing any protected entry field. It detects accidental corruption, not malicious modifications.

## Terms

- **Packed entry:** A structure stored without compiler-inserted padding.
- **Self-inclusion:** Including a checksum field in its own checksum calculation.
