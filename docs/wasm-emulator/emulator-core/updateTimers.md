# `updateTimers`

## Essence
Advances the CHIP-8 timers through the Wasm core, using a bulk export when available.

## Contract
- **Input:** Number of timer ticks; defaults to one.
- **Output:** None.
- **Side effects:** Calls `module._update_timers()`.

## Internals
For positive tick counts, calls `_update_timers_many(ticks)` when present; otherwise invokes `_update_timers()` once per tick.

## Potential weak points
Fallback execution assumes `_update_timers` exists; exceptions from module exports propagate.

## Glossary
- **Timer:** a machine value updated over time, commonly used for CHIP-8 delays.
