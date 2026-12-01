# `vfs_set_catalog_id`

## 1. Essence

Associates an existing file with a catalogue record.

## 2. Contract

- **Input:** Filename and 32-bit catalogue ID.
- **Output:** `0` on success or `-1` if the entry is missing or fails checksum validation.
- **Side effects:** Updates the directory entry, refreshes its checksum, and marks the disk dirty.

## 3. Under the hood

The file is resolved by name and its current entry checksum is checked before the ID is changed. The refreshed entry checksum protects the new association against accidental corruption.

## 4. Potential weak points

The numeric ID is a lookup hint, not proof of authenticity; trust must come from the separate ROM integrity manifest.

## Terms

- **Association:** A stored link between a file and another record.
- **Integrity manifest:** Expected hashes used to verify catalogue ROM content.
