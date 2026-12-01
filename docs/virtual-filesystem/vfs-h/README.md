# `src/vfs.h` — Source file

**Source path:** `src/vfs.h`

## Responsibility

Declares the filename-based virtual filesystem API for content, JSON metadata, catalog IDs, size, and deletion. The file defines declarations; function behavior is specified by the implementation pages linked below.

## Functions in this file

- [`vfs_write`](../vfs-c/vfs-write.md)
- [`vfs_get_file_size`](../vfs-c/vfs-get-file-size.md)
- [`vfs_read`](../vfs-c/vfs-read.md)
- [`vfs_delete`](../vfs-c/vfs-delete.md)
- [`vfs_write_with_metadata`](../vfs-c/vfs-write-with-metadata.md)
- [`vfs_get_metadata_size`](../vfs-c/vfs-get-metadata-size.md)
- [`vfs_read_metadata`](../vfs-c/vfs-read-metadata.md)
- [`vfs_write_metadata`](../vfs-c/vfs-write-metadata.md)
- [`vfs_delete_metadata`](../vfs-c/vfs-delete-metadata.md)
- [`vfs_set_catalog_id`](../vfs-c/vfs-set-catalog-id.md)

## Terminology

- **Declaration:** A promise to the compiler about a function's name, parameters, and return type.
- **Implementation:** The code that performs the declared work.
- **Static:** A C item visible only inside its source file.
