# Virtual Filesystem

## Purpose

Implements an in-memory disk image, a compact FAT-like cluster allocator and directory, and filename-based file operations.

## Operation and data flow

The CHIP-8 development syscall in `chip8.c` validates guest memory and request data before calling `vfs.c`. VFS resolves names through FAT directory entries and stores file bytes through FAT cluster chains. `disk_storage.c` owns the backing byte array and dirty flag; `fat.c` lays metadata and data regions into it. Format version 3 keeps the 64-file limit and stores optional JSON catalog metadata in its own cluster chain. CRC-32 checks directory entries, file payloads, and metadata; this detects accidental damage but is not an authenticity mechanism. Version-2 and legacy disk images are validated and migrated without dropping stored metadata.

The React store writes the full game record, including unused palette/options fields. For store ROMs, the app also checks a bundled SHA-256 Merkle manifest; damaged files are marked in the disk UI and can be replaced in place from the verified store source. Non-store files receive CRC checks but have no trusted store reference. Damaged or unknown non-empty images are rejected rather than silently formatted. To migrate a raw legacy image separately, run `npm run migrate:disk -- input.img output.img` (the image must be exactly 1 MiB and the WebAssembly build tools must be installed).

## Source files

- [`src/disk_storage.c`](./disk-storage-c/README.md) — Owns the fixed-size disk byte array and its dirty marker, exposing the pointer used by FAT.
- [`src/disk_storage.h`](./disk-storage-h/README.md) — Declares disk size and access, dirty-state, and clearing operations.
- [`src/fat.c`](./fat-c/README.md) — Maps the disk image into boot-sector, FAT, root-directory, and data-area regions; formats it and allocates, reads, and frees cluster chains.
- [`src/fat.h`](./fat-h/README.md) — Defines the on-disk boot-sector and directory-entry layouts, FAT constants, and low-level filesystem declarations.
- [`src/vfs.c`](./vfs-c/README.md) — Provides filename-based file operations over FAT directory entries and cluster chains.
- [`src/vfs.h`](./vfs-h/README.md) — Declares the filename-based virtual filesystem read, write, size, and delete API.

## Terminology

- **Disk image:** A byte array that acts as the complete virtual disk.
- **Cluster:** A fixed-size block used to hold file data.
- **FAT chain:** Links from one file-data cluster to the next.
- **Directory entry:** Metadata naming a file and locating its first cluster.
- **Dirty flag:** A marker that disk contents have changed.
- **CRC-32:** A checksum used to detect accidental changes to entries, payload bytes, and metadata; not an authentication mechanism.
- **Catalog ID:** An identifier linking a stored ROM to its catalogue record.
- **Migration:** Validating and converting an older disk layout into the current format.
