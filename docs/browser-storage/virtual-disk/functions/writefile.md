# `VirtualDisk.writeFile`

## 1. Essence

Stores non-empty bytes and optional JSON metadata on the virtual disk.

## 2. Contract

- **Input:** Valid filename, `Uint8Array`, and optional serializable metadata.
- **Output:** `true` after a successful write; `false` for validation or documented VFS write failures.
- **Side effects:** Allocates Wasm buffers, writes payload/metadata, associates a catalogue ID when metadata has a trusted slug, and frees temporary memory in `finally`.

## 3. Under the hood

Filename, payload, and JSON metadata are copied into Wasm memory. Metadata writes use `vfs_write_with_metadata`; plain writes use `vfs_write` and preserve attached metadata. The integrity manifest maps a metadata slug to its catalogue ID.

## 4. Potential weak points

Metadata must serialize to JSON and fit the disk limit. A failure to persist the catalog ID after file writing throws, so callers must surface that error rather than assume a clean success.

## Terms

- **Serialization:** Converting an object to a storable byte/text representation.
- **Wasm buffer:** Temporary memory owned by the WebAssembly module.
- **Catalog ID:** Numeric association to a trusted catalogue entry.
