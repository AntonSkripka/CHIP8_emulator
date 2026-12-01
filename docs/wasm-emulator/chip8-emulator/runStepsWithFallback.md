# `runStepsWithFallback`

## 1. Essence

Runs instructions one at a time when the Wasm batch API is unavailable.

## 2. Contract

- **Input:** Maximum instruction count and optional program exit address.
- **Output:** None.
- **Side effects:** Advances the core, reports runtime faults, and reports a matching program exit.

## 3. Under the hood

Before each step, captures the instruction PC. After stepping, it checks the runtime fault code and reports the fault with the captured PC; otherwise, it checks whether the new PC matches the configured exit address. Execution ends at the limit, on a fault, or on program exit.

## 4. Potential weak points

This compatibility path executes instructions individually and does not provide the batch path's reduced JS/Wasm boundary crossings.

## Terms

- **Fallback:** Alternate implementation used when the preferred API is unavailable.
- **Program exit address:** PC value marking the end of a compiled program.
