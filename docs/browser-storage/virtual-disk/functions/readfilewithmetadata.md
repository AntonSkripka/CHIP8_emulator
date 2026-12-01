# `VirtualDisk.readFileWithMetadata`

## 1. Essence

Reads a file's payload and optional JSON metadata from the virtual disk.

## 2. Contract

- **Input:** Filename.
- **Output:** `{ bytes, metadata }`, or `null` for missing/invalid files.
- **Side effects:** Allocates and frees Wasm buffers; throws `DiskIntegrityError` when VFS reports data corruption.

## 3. Under the hood

The method reads payload and metadata through their VFS exports, uses disk checksums, copies bytes out of the Wasm heap, and parses metadata as JSON when present.

## 4. Potential weak points

Malformed JSON metadata raises an error; callers must distinguish it from a missing file and a checksum failure.

## Terms

- **Payload:** Primary file bytes.
- **Metadata:** Additional JSON properties.
- **Heap copy:** Independent JavaScript bytes copied from Wasm memory.
