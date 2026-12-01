# `formatCorruptStatus`

## 1. Essence

Formats a readable corruption label, optionally listing affected ROM chunks.

## 2. Contract

- **Input:** Integrity result with optional `corruptedChunks`.
- **Output:** `CORRUPTED` or a label listing one-based block numbers.
- **Side effects:** None.

## 3. Under the hood

Converts zero-based chunk indexes to one-based display numbers; when no indexes exist, it uses the generic corruption label.

## 4. Potential weak points

The label is presentation-only and does not change file integrity status or restoreability.

## Terms

- **Chunk:** Fixed-size byte range in a ROM.
- **One-based index:** Numbering that begins at 1 for display.
