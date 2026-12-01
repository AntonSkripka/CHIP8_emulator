# `input.wait_for_key`

## 1. Essence

Waits for a key press and returns its key index.

## 2. Contract

- **Input:** None.
- **Output:** Pressed key index as `u4`.
- **Side effects:** Blocks the guest program until keypad input is received.

## 3. Under the hood

Delegates to `keypad.wait_for_key`, which applies the runtime's key-wait semantics.

## 4. Potential weak points

The caller has no timeout or cancellation parameter; progress depends on input delivery.

## Terms

- **Blocking wait:** An operation that pauses until a condition occurs.
- **Key index:** Numeric identity of one of the 16 CHIP-8 keys.
