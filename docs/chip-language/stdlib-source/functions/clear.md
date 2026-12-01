# `graphics.clear`

## 1. Essence

Clears the CHIP-8 display.

## 2. Contract

- **Input:** None.
- **Output:** None.
- **Side effects:** Clears the emulated display through the built-in `screen` module.

## 3. Under the hood

The wrapper forwards to `screen.clear`; the runtime marks display state for redraw.

## 4. Potential weak points

This affects the whole display and does not preserve previous pixels.

## Terms

- **Display buffer:** Memory representing visible pixels.
- **Built-in module:** Compiler-provided operations.
