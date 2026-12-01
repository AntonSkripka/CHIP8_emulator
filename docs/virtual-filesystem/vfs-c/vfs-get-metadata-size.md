# `vfs_get_metadata_size`

## 1. Essence

Returns the stored metadata length for a named file.

## 2. Contract

- **Input:** Filename.
- **Output:** Metadata byte count, or zero when absent, invalid, or empty.
- **Side effects:** None.

## 3. Under the hood

The filename is resolved to a directory entry, then the metadata size is checked against the maximum file size before it is returned.

## 4. Potential weak points

Zero does not distinguish an absent file from an existing file without metadata.

## Terms

- **Metadata:** Additional file information stored separately from payload bytes.
- **Directory entry:** On-disk record containing file properties.
