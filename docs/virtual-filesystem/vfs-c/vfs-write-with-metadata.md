# `vfs_write_with_metadata`

## 1. Essence

Writes a file payload and its optional metadata as one VFS operation.

## 2. Contract

- **Input:** Filename, payload pointer/size, metadata pointer/size.
- **Output:** `0` on success; a non-zero status on invalid input, allocation failure, or insufficient space.
- **Side effects:** Allocates payload and metadata cluster chains, updates the directory entry and CRCs, and marks the disk dirty.

## 3. Under the hood

The shared write path validates the name and sizes, stages new cluster chains, then replaces the directory entry with payload and metadata locations and checksums. Existing metadata is not implicitly preserved by this API.

## 4. Potential weak points

Callers must interpret failure codes and avoid assuming the previous contents were replaced. Both payload and metadata consume the same finite cluster pool.

## Terms

- **Payload:** The file's primary byte content.
- **Metadata:** Additional descriptive bytes stored alongside the file.
- **Cluster chain:** Linked disk blocks used to store a file.
