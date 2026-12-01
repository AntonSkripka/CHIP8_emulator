# `Chip8Core.getFaultPC`

## 1. Essence

Returns the PC associated with the latest runtime fault, with a compatibility fallback.

## 2. Contract

- **Input:** None.
- **Output:** Fault address from `_get_fault_pc`, or current PC when the export is unavailable.
- **Side effects:** None.

## 3. Under the hood

The wrapper checks whether the module exports `_get_fault_pc`; older modules fall back to `getPC()`.

## 4. Potential weak points

The fallback is the current PC, not necessarily the original fault location.

## Terms

- **Compatibility fallback:** Alternative behavior for an older module.
- **PC:** Program counter.
