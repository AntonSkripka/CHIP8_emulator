# `run_steps`

## 1. Essence

Executes a bounded number of instructions and stops early on fault or an exit address.

## 2. Contract

- **Input:** Maximum instruction count and optional exit PC (`UINT16_MAX` disables exit checking).
- **Output:** Packed `uint32_t`: top two bits encode limit/exit/fault status; lower 30 bits encode executed instructions.
- **Side effects:** Advances CPU state and records a runtime fault as instructions execute.

## 3. Under the hood

The function refuses to proceed if a fault is already present, then executes until the step limit, a new fault, or a matching PC. It packs status in bits 30–31 and step count below. An instruction that faults still contributes to the executed count.

## 4. Potential weak points

The caller must decode the packed return value and bound step counts to the 30-bit count field. Exit detection compares the resulting PC after each instruction.

## Terms

- **Batch:** Several instructions executed in one call.
- **Exit PC:** Address that signals a compiled program's completion.
- **Packed status:** Multiple values encoded into one integer.
