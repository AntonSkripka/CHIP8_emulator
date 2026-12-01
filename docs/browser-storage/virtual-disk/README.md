# `VirtualDisk`

**Source:** `web/src/storage/virtual_disk.js`

## Purpose

Provides JavaScript file operations over the virtual file system exported by the Wasm module, including CRC-32 and store-manifest integrity checks.

## Operation

The module-level filename validator limits names to 1–17 characters and at most 17 UTF-8 bytes, rejects NUL, and requires a string. File methods allocate temporary Wasm memory for NUL-terminated names and content, invoke VFS/FAT exports, translate documented numeric outcomes into booleans or `null`, and free allocations in `finally` blocks. Directory listing reads names, sizes, and catalog IDs up to the Wasm-reported maximum file count. `writeFile` accepts optional JSON metadata; `readFileWithMetadata` returns it with the bytes while `readFile` remains payload-only. Store entries preserve the game record, including options and color palettes; plain payload replacement preserves existing metadata. `verifyFileIntegrity` checks disk CRCs and, for catalog ROMs, the bundled SHA-256 Merkle manifest. CRC-32 detects accidental damage but is not authentication. Disk UI blocks corrupted files and offers restoration only when a trusted catalog identity is available.

## Key method pages

- [`writeFile`](./functions/writefile.md)
- [`readFileWithMetadata`](./functions/readfilewithmetadata.md)
- [`verifyFileIntegrity`](./functions/verifyfileintegrity.md)
- [`getCatalogSlug`](./functions/getcatalogslug.md)

## Terms

- **VFS:** virtual file system that stores files inside the emulated disk.
- **FAT:** directory/allocation interface exposed by the module.
- **NUL-terminated:** text bytes followed by a zero byte marking the end.
- **UTF-8:** encoding that represents text as one or more bytes per character.
