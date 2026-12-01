# createBuiltinModules

**Summary:** Create built-in modules.

**Source:** `web/src/compiler/stdlib.js` (line 12)

## Contract

- **Input:** None; creates a fresh built-in module map.
- **Output:** New Map containing `disk`, `screen`, `keypad`, and `timers` module descriptors.
- **Side effects:** Creates a fresh map of compiler-provided built-in modules.

## Implementation

Builds signatures for disk content/metadata operations, screen clearing/drawing, key state/input, and timer reads/writes. Disk calls carry operation IDs, result parameter indexes, and array size/mutability constraints used by compiler lowering.

**Possible weak points**: Built-in names, operation IDs, and parameter layouts are hard-coded and must match compiler lowering and the runtime ABI.

## Terms

A **built-in module** is compiler-provided rather than loaded from a `.chip` file. A **parameter descriptor** records type, mutability, and optional array-length constraints.
