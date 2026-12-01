# `fat_crc32`

## 1. Essence

Calculates a CRC-32 checksum for a byte range.

## 2. Contract

- **Input:** Byte pointer and byte count.
- **Output:** 32-bit checksum.
- **Side effects:** None.

## 3. Under the hood

The function applies the reflected CRC-32 polynomial `0xEDB88320` from an all-ones initial state and complements the result. The same routine protects payloads, metadata, and directory entries.

## 4. Potential weak points

CRC-32 detects accidental corruption but is not collision-resistant authentication and must not be used to establish a trusted ROM source.

## Terms

- **Checksum:** A compact value used to detect changes.
- **Polynomial:** A bit-level rule used by the CRC recurrence.
