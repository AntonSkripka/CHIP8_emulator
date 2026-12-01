# `vfs_delete_metadata`

## 1. Essence

Removes the metadata chain associated with a file.

## 2. Contract

- **Input:** Filename.
- **Output:** `0` on success, `-1` when the entry is missing, `-2` when its checksum is invalid.
- **Side effects:** Frees metadata clusters, clears metadata fields/checksum, and marks the disk dirty when state changes.

## 3. Under the hood

After validating the directory entry, the function releases any metadata chain and resets its size, start cluster, and metadata CRC. It then recomputes the directory-entry checksum.

## 4. Potential weak points

The operation does not remove file payload bytes. Callers must distinguish metadata deletion from deleting the whole file.

## Terms

- **Metadata chain:** Clusters storing auxiliary file data.
- **Checksum refresh:** Recomputing the checksum after changing a protected entry.
