# `src/chip8.h` — Source file

**Source path:** `src/chip8.h`

## Responsibility

Defines the CHIP-8 state layout, memory/display constants, runtime fault codes, VFS operation/status codes including metadata operations and corruption, and runtime API declarations for batch execution and diagnostics.

## Functions in this file

- [`get_execution_fault`](../chip8-c/get-execution-fault.md)
- [`set_chip8_dev_mode`](../chip8-c/set-chip8-dev-mode.md)
- [`set_memory_readonly_range`](../chip8-c/set-memory-readonly-range.md)
- [`run_steps`](../chip8-c/run-steps.md)
- [`get_fault_pc`](../chip8-c/get-fault-pc.md)
- [`get_sound_timer`](../chip8-c/get-sound-timer.md)

## Terminology

- **Declaration:** A promise to the compiler about a function's name, parameters, and return type.
- **Implementation:** The code that performs the declared work.
- **Static:** A C item visible only inside its source file.
