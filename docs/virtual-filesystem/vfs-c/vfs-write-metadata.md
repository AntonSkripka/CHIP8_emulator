# `vfs_write_metadata`

## 1. Essence

Replaces the metadata attached to an existing file.

## 2. Contract

- **Input:** Filename, non-empty metadata pointer, and byte count.
- **Output:** `0` on success, `-1` for invalid input/missing file, `-2` for no space, `-3` for an invalid entry checksum.
- **Side effects:** Allocates a replacement metadata chain, frees the prior chain, updates CRCs, and marks disk memory dirty.

## 3. Under the hood

The existing directory entry is validated before allocating new metadata storage. The new chain and CRC are installed only after allocation succeeds; then the previous chain is released.

## 4. Potential weak points

The metadata length must be non-zero and within the FAT file-size limit. The API does not parse or validate JSON syntax.

## Terms

- **Replacement chain:** New cluster sequence used instead of the old metadata storage.
- **Dirty:** Modified and requiring persistence.
