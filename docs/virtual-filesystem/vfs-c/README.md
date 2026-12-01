# `src/vfs.c` — Source file

**Source path:** `src/vfs.c`

## Responsibility

Provides filename-based file operations over FAT directory entries and cluster chains.

File content and optional JSON metadata use separate cluster chains. VFS verifies directory-entry and payload/metadata CRCs when reading; ordinary `vfs_write` preserves attached metadata, while the metadata-aware operations can replace or remove it.

## Functions in this file

- [`safe_copy_filename`](./safe-copy-filename.md)
- [`match_filename`](./match-filename.md)
- [`find_directory_entry`](./find-directory-entry.md)
- [`vfs_delete`](./vfs-delete.md)
- [`mark_disk_as_dirty`](./mark-disk-as-dirty.md)
- [`vfs_write`](./vfs-write.md)
- [`vfs_get_file_size`](./vfs-get-file-size.md)
- [`vfs_read`](./vfs-read.md)
- [`vfs_write_with_metadata`](./vfs-write-with-metadata.md)
- [`vfs_get_metadata_size`](./vfs-get-metadata-size.md)
- [`vfs_read_metadata`](./vfs-read-metadata.md)
- [`vfs_write_metadata`](./vfs-write-metadata.md)
- [`vfs_delete_metadata`](./vfs-delete-metadata.md)
- [`vfs_set_catalog_id`](./vfs-set-catalog-id.md)

## Terminology

- **Declaration:** A promise to the compiler about a function's name, parameters, and return type.
- **Implementation:** The code that performs the declared work.
- **Static:** A C item visible only inside its source file.
