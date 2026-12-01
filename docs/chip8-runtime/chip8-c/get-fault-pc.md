# `get_fault_pc`

## 1. Essence

Returns the address of the instruction that caused the recorded execution fault.

## 2. Contract

- **Input:** None.
- **Output:** 16-bit guest-memory address.
- **Side effects:** None.

## 3. Under the hood

The runtime records the current PC when a fault is raised and exposes that saved address for source-map diagnostics.

## 4. Potential weak points

The address is meaningful only when an execution fault has been recorded; callers should check fault status first.

## Terms

- **Fault PC:** Program counter saved at the point of an execution error.
- **Source map:** Mapping between guest addresses and source locations.
