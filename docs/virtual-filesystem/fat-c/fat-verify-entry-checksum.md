# `fat_verify_entry_checksum`

## 1. Essence

Checks whether a directory entry matches its stored CRC-32.

## 2. Contract

- **Input:** Read-only entry pointer.
- **Output:** `false` for null or mismatch; otherwise checksum validity.
- **Side effects:** Copies the entry locally and calculates CRC without changing disk memory.

## 3. Under the hood

The stored checksum is saved, the copy's checksum field is zeroed, and CRC-32 is recomputed over the full packed structure for comparison.

## 4. Potential weak points

Integrity is only as strong as CRC-32 and can be recomputed by an attacker; it does not authenticate a directory entry.

## Terms

- **Integrity check:** A test for unintended data changes.
- **Packed structure:** A structure whose fields have no alignment padding.
