# `Chip8Core`

**Source:** `web/src/core/emulator_core.js`

## Purpose

Provides the browser application with a JavaScript API for the WebAssembly CHIP-8 machine.

## Operation

The wrapper keeps the module and assembler reference and caches pointers to WebAssembly memory regions after initialization. Most methods forward to exported `_...` functions. `runSteps` uses the optional batch executor, extracts its status and executed-count fields, and `getFaultPC` reports the failing instruction address when supported. Timer advancement uses the bulk export when available and preserves a one-tick fallback. The wrapper also normalizes quirk flags, validates memory segments/read-only ranges, and creates typed-array views over the module's shared heap.

## Method pages

Every method, including the constructor and API accessors, has an individual page in this directory.

## Terms

- **WebAssembly (Wasm):** a compact instruction format executed by a browser runtime.
- **Heap:** module-managed memory exposed to JavaScript as a typed array.
- **Pointer:** a numeric position in that memory.
- **Typed-array view:** a JavaScript window onto a section of a binary buffer.
