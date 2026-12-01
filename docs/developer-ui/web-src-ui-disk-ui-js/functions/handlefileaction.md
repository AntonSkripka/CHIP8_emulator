# `handleFileAction`

**Source:** `web/src/ui/disk_ui.js` · **Declaration:** `handleFileAction(file.name)`

## Essence

Reads payload and metadata; reports detected integrity failures, loads `.asm`/`.chip` source, or sends other files and metadata to the ROM runner.

## Contract

- **Input:** `filename` from the source declaration.
- **Output:** Returns the value described by the source branches.
- **Side effects:** May display an alert, call the source loader or ROM runner, and log the action.

## Deep explanation

It prefers `readFileWithMetadata` and falls back to payload-only `readFile`. A `DISK_INTEGRITY_ERROR` is surfaced to the user; other exceptions propagate. Source suffixes are checked case-insensitively and decoded as text. Binary files are passed to `onRunRom` with their metadata.

## Potential weak points

Classification is suffix-based; every other non-empty file is treated as a ROM. The fallback path without metadata cannot pass saved options to the runner.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
