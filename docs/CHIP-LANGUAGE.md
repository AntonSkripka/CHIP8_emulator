# CHIP Language: a practical guide

This guide is for learning to write programs in the CHIP Language currently
implemented in the project. It starts with a program you can run, then
introduces the language in the order you are likely to need it. The final
sections collect library APIs, limitations, and machine details for reference.

## Contents

1. [Run your first program](#1-run-your-first-program)
2. [The basic shape of a program](#2-the-basic-shape-of-a-program)
3. [Types and expressions](#3-types-and-expressions)
4. [Decisions and loops](#4-decisions-and-loops)
5. [Arrays](#5-arrays)
6. [Functions and modules](#6-functions-and-modules)
7. [Strings](#7-strings)
8. [Graphics, input, and timers](#8-graphics-input-and-timers)
9. [Reading and writing files](#9-reading-and-writing-files)
10. [Safe thin pointers](#10-safe-thin-pointers)
11. [Common errors and debugging](#11-common-errors-and-debugging)
12. [Current limitations](#12-current-limitations)
13. [How the program runs](#13-how-the-program-runs)
14. [Where to go next](#14-where-to-go-next)

## 1. Run your first program

CHIP Language is a compiled language for this project's CHIP-8 emulator. It is
not CHIP-8 Assembly: the compiler turns functions, variables, and expressions
into a CHIP-8 program for the `chip8-dev` profile.

Create a source file with the `.chip` extension and compile it with the IDE's
**COMPILE CHIP LANGUAGE** button. **COMPILE & RUN** is the separate assembly
path.

```chip
import graphics;

fn u8 main() {
    graphics.clear();
    graphics.draw_hex_byte(20, 12, 0x2A);
    return 0;
}
```

The program clears the display and draws the hexadecimal value `2A`. Every
program needs `fn u8 main()` as its entry point. Its returned `u8` is the exit
code shown by the IDE after the program stops.

## 2. The basic shape of a program

A source file can contain imports, static arrays, and functions. Static arrays
go at the top level, outside functions.

```chip
data u8 values[3] = [10, 20, 30];

fn u8 main() {
    u8 first = values[0];
    return first;
}
```

Statements end with `;`. Do not add a semicolon after a block's closing `}`.
Names are case-sensitive. Comments use `//` for the rest of a line or
`/* ... */` for a block.

Local variables need both a type and an initial value:

```chip
u8 count = 0;
bool finished = false;
```

Variables are visible from their declaration to the end of their block.
Nested blocks may declare a variable with the same name as an outer variable.

## 3. Types and expressions

Numeric types have fixed widths. Values of different numeric types do not mix
implicitly; use `as` when you intend to convert one.

| Type | Range | Storage |
|---|---:|---:|
| `u4` | 0 to 15 | 1 byte |
| `i4` | -8 to 7 | 1 byte |
| `u8` | 0 to 255 | 1 byte |
| `i8` | -128 to 127 | 1 byte |
| `u16` | 0 to 65535 | 2 bytes |
| `i16` | -32768 to 32767 | 2 bytes |
| `u32` | 0 to 4294967295 | 4 bytes |
| `i32` | -2147483648 to 2147483647 | 4 bytes |
| `bool` | `false` or `true` | 1 byte |

`u4` and `i4` values still occupy a full byte; array elements are not packed.
`i4` values are sign-extended in their storage byte. Arithmetic wraps at the
type's width. Signed division truncates toward zero. Signed `>>` is
arithmetic; unsigned `>>` is logical. A shift count at least as large as the
type width produces zero, or sign-fill for a negative signed right shift.
Division or remainder by zero stops the program with a runtime error.

Integer literals can be decimal or hexadecimal (`42`, `0x2A`), up to
`0xFFFFFFFF`. Without a surrounding type, non-negative literals up to 255 are
`u8`, up to 65535 are `u16`, and larger supported literals are `u32`. A
negative value uses unary `-`; a typed declaration supplies context for
signed minimum values.

```chip
i16 offset = -12;
u32 total = 100000;
u8 lowByte = total as u8; // narrowing keeps the low 8 bits
```

Widening a signed value extends its sign; widening an unsigned value adds
zeroes. Narrowing truncates to the destination width.

The language also supports byte character literals and UTF-8 string literals:

```chip
u8 letter = 'A';
u8 escaped = '\x2A';
string greeting = "hello";
```

Character literals represent one printable ASCII byte or an escape:
`\n`, `\r`, `\t`, `\0`, `\\`, `\'`, or `\xNN`. String literals are UTF-8;
supported escapes are `\n`, `\r`, `\t`, `\0`, `\\`, `\"`, and `\xNN`. The
resulting string bytes must be valid UTF-8.

### Operators

Numeric operators: `+`, `-`, `*`, `/`, `%`, `&`, `|`, `^`, `~`, `<<`, and
`>>`. Comparisons are `<`, `>`, `<=`, `>=`, `==`, and `!=`. `!`, `&&`, and
`||` operate on booleans. Comparisons produce `bool`; integer conditions are
not accepted. Ordering comparisons are signed for `i4`/`i8`/`i16`/`i32` and
unsigned for `u4`/`u8`/`u16`/`u32`. Binary operators associate left to right;
assignment associates right to left.

From highest to lowest, precedence is: calls, indexing, grouping and casts;
unary `! - ~ & *`; `* / %`; `+ -`; `<< >>`; ordering comparisons; equality;
bitwise `&`; bitwise `^`; bitwise `|`; `&&`; `||`; assignment `=`.
`&&` and `||` short-circuit.

## 4. Decisions and loops

Use `if`/`else` for a decision and `while` for repetition. Conditions must be
`bool`.

```chip
fn u8 main() {
    u8 count = 0;
    while (count < 5) {
        count = count + 1;
    }

    if (count == 5 && true) {
        return count;
    } else {
        return 0;
    }
}
```

The language currently has no `for`, `break`, or `continue`. Use a `while`
condition to control a loop. A semicolon by itself (`;`) is an empty
statement.

## 5. Arrays

Arrays have a fixed size and are declared at file scope:

```chip
data u8 scores[3] = [7, 12, 9];
rodata u8 sprite[3] = [0x3C, 0x7E, 0x3C];
bss u16 totals[4];
```

- `data` is initialized and can be read or changed.
- `rodata` is initialized and read-only.
- `bss` starts at zero when the language program starts.

Array elements can use any numeric type. A multi-byte element is stored
big-endian. Arrays have at least one element; local arrays and global scalar
variables are not supported.

Read or write one element with `array[index]`. An index must be `u4`, `u8`, or
`u16`. `len(array)` returns the element count as `u16`, including for an array
parameter. A constant out-of-range index is rejected by the compiler; a
dynamic out-of-range index stops the program with a memory-bounds fault.

Pass an array to a function by reference. Parameters are read-only unless
declared `mut`:

```chip
fn u16 sum(values: u8[]) {
    u16 result = 0;
    u16 index = 0;
    while (index < len(values)) {
        result = result + values[index] as u16;
        index = index + 1;
    }
    return result;
}

fn increment_first(mut values: u8[]) {
    values[0] = values[0] + 1;
    return;
}
```

The actual array length is passed with the reference, so indexing inside a
function is checked against the caller's array length. A mutable parameter
can change the caller's array; an ordinary parameter cannot.

## 6. Functions and modules

Put a result type after `fn` to return a value. Omitting it declares a
procedure. Parameters have the form `name: type`; separate them with commas.

```chip
fn u8 add(left: u8, right: u8) {
    return left + right;
}

fn announce(value: u8) {
    // Call a library function here if needed.
    return;
}
```

Value-returning functions must return a value on every path. Procedures use
`return;`. Functions can return a numeric value or `bool`; arrays, strings,
and pointers are passed as parameters and cannot be returned. Direct and
indirect recursion are currently rejected.

Functions may appear before or after their callers in one file. To share code,
save it in a `.chip` module and export a function with `pub`:

```chip
// rle.chip
pub fn u8 first_value(values: u8[]) {
    return values[0];
}
```

Import it and call it with its module name:

```chip
import rle.first_value;

data u8 values[2] = [7, 9];

fn u8 main() {
    return rle.first_value(values);
}
```

Imports are resolved when the program is compiled. Cyclic imports are not
allowed. In imported modules, only `pub` functions and `pub rodata` arrays can
be accessed; public `data` and `bss` arrays are not supported.

## 7. Strings

`string` represents an immutable UTF-8 byte sequence. A string literal can
initialize a local `string` or be passed to a `string` parameter. Strings
cannot be changed or indexed directly, and cannot be returned from a function.
`len(value)` returns the number of bytes, not Unicode characters.

Import `string` for helpers written in CHIP Language:

```chip
import string;

fn bool is_greeting(value: string) {
    return string.equals(value, "hello");
}
```

The module provides:

| Function | Result | Behavior |
|---|---|---|
| `string.byte_len(value)` | `u16` | UTF-8 byte length |
| `string.equals(left, right)` | `bool` | Compares the byte sequences |
| `string.copy_to(value, mut output)` | `bool` | Copies if output fits; otherwise returns `false` without writing |

Copies do not append a zero byte. Empty strings are supported. String bytes
are stored in read-only program memory.

## 8. Graphics, input, and timers

These source modules are bundled with the application and are available as
compiler fallbacks; they are not automatically copied to the virtual disk.
A matching module file on the virtual disk takes precedence.
A matching module file on the virtual disk takes precedence.

### Graphics

```chip
import graphics;

rodata u8 icon[3] = [0x3C, 0x7E, 0x3C];

fn u8 main() {
    graphics.clear();
    u8 collision = graphics.draw_sprite(10, 8, icon, 3);
    graphics.draw_hex_digit(20, 8, 0xA);
    return collision;
}
```

`graphics.draw_sprite(x, y, sprite, height)` treats each `u8` array element as
one row of eight pixels, most-significant bit first. `height` is `u4`; a
height greater than the array length causes a memory-bounds fault, and zero
draws nothing. Coordinates wrap at the 64×32 screen edges. Drawing XORs pixels
and returns `1` if it erased any previously set pixel, otherwise `0`.
`draw_hex_digit` draws one digit (`0`–`F`) from the emulator's built-in font;
`draw_hex_byte(x, y, value)` draws two digits. `graphics.clear()` clears the
display.

### Keyboard

```chip
import input;

fn u8 main() {
    if (input.is_pressed(0xB)) {
        return 1;
    }
    return input.wait_for_key() as u8;
}
```

`input.is_pressed(key: u4)` returns `bool`. `input.wait_for_key()` pauses
until a CHIP-8 key is pressed and returns its value from `0` to `F`. In the
example, a key already held at startup returns `1`; otherwise the program
waits for a key and returns its value.

### Timers

`timer.get_delay()` returns the delay timer as `u8`;
`timer.set_delay(value)` sets it, and `timer.set_sound(value)` sets the sound
timer. `timer.wait(ticks)` waits by polling the delay timer, with timer ticks
at 60 Hz. The sound timer is exposed, but the emulator does not yet produce
audio. Waiting for a key leaves execution at the key-wait instruction while
emulator timers continue to advance.

## 9. Reading and writing files

The built-in `disk` module accesses the emulator's virtual disk. Filenames are
UTF-8 byte arrays of 1–17 bytes. File reads and writes operate on a whole
file; there is no offset-based/chunked I/O yet.

```chip
import disk;

rodata u8 filename[8] = ['D', 'A', 'T', 'A', '.', 'B', 'I', 'N'];
bss u8 contents[32];
bss u8 bytes_read[4];

fn u8 main() {
    u8 status = disk.read_file(filename, contents, bytes_read);
    if (status != 0) {
        return status;
    }
    return contents[0];
}
```

The output arrays `size_out` and `bytes_read` must each be at least four bytes.
The size is written as a big-endian `u32`; output arrays must not alias an
input array. A too-small read buffer is left unchanged, and `bytes_read`
contains the required size. Other errors set the result field to zero.

| Function | Purpose |
|---|---|
| `disk.file_size(filename, size_out)` | Get a file's size |
| `disk.read_file(filename, buffer, bytes_read)` | Read a whole file |
| `disk.write_file(filename, data)` | Write a whole file |
| `disk.delete_file(filename)` | Delete a file |
| `disk.metadata_size(filename, size_out)` | Get metadata size |
| `disk.read_metadata(filename, buffer, bytes_read)` | Read metadata |
| `disk.write_metadata(filename, data)` | Replace metadata |
| `disk.delete_metadata(filename)` | Delete metadata without deleting the file |

Each function returns a `u8` status: `0` success, `1` not found, `2` invalid
argument, `3` buffer too small, `4` insufficient disk space, `5` file limit
reached, `6` VFS error, and `7` unknown operation. Exposed `disk` functions
do not normally produce status `7`. If a file has no metadata,
`metadata_size` succeeds with size zero and `read_metadata` returns not found.
The `disk` module is compiler-provided; its functions do not need a user
`.chip` implementation.

## 10. Safe thin pointers

Pointers are an advanced feature. The current implementation supports
non-null thin pointers to numeric array elements as function parameters:

```chip
data u16 values[2] = [10, 20];

fn u16 read_value(pointer: *u16) {
    return *pointer;
}

fn write_value(mut pointer: *u16, value: u16) {
    *pointer = value;
    return;
}

fn u8 main() {
    write_value(&values[1], 42);
    return read_value(&values[1]) as u8;
}
```

`&array[index]` creates the address and checks the index. `*pointer` reads the
element; assigning to `*pointer` writes it only when the parameter is declared
`mut`. The compiler tracks which array and element a pointer came from. At a
function call, overlapping references are rejected if either is mutable;
read-only aliases are allowed. Dynamic indexes into the same array are
considered potentially overlapping.

A pointer carries only an address, not an array length. In this MVP it cannot
be stored in a local variable, returned, cast, compared, or used in pointer
arithmetic. Pointers to local variables and strings, raw pointers, and `null`
are not supported.

## 11. Common errors and debugging

- **A type mismatch:** numeric types do not convert implicitly. Add an
  intentional cast, such as `value as u16`.
- **A local array declaration fails:** `data`, `rodata`, and `bss` arrays must
  be declared outside functions. Local arrays are not supported.
- **The compiler cannot find `main`:** add `fn u8 main() { ... }` with no
  parameters.
- **A return-path error:** every path through a value-returning function must
  reach `return value;`. Procedures use `return;`.
- **An index fails at runtime:** dynamic array indexes and pointer creation
  are bounds-checked. Check the index against `len(array)`.
- **The program stops on division:** division and remainder by zero are fatal
  runtime errors.

Compiler diagnostics include the source file and location. Runtime faults
stop execution and the IDE highlights the corresponding source line when
available. A normal return from `main` stops the idle loop and displays its
exit code.

## 12. Current limitations

The following are not supported yet:

- global scalar variables, local arrays, and dynamic allocation;
- `for`, `break`, and `continue`;
- direct or indirect recursion;
- string indexing, mutation, and return values;
- pointer locals, returns, arithmetic, raw pointers, and nullable pointers;
- multiple return values and array returns;
- explicit section addresses or language-level `ORG`;
- public `.data`/`.bss` arrays and module re-exports;
- SCHIP and XO-CHIP instruction profiles.

Static arrays are placed automatically. Code and arrays share the CHIP-8 RAM
available to the program, so large programs or buffers can run out of memory.
The standard libraries use the same language and compiler; hardware-specific
operations are provided by compiler built-ins.

## 13. How the program runs

The compiler emits code for the project's `chip8-dev` profile: CHIP-8 plus
project-specific instructions. It does not target SCHIP or XO-CHIP. Compiled
programs run in the emulator; the language does not execute in JavaScript.

CHIP-8 has 4096 bytes of memory, with `0x000..0x1FF` reserved. A language
program has `0x200..0xFFF` available for code and static data: 3584 bytes in
total. Sections are placed automatically in this order:

1. `.text` — generated instructions;
2. `.data` — initialized writable arrays;
3. `.rodata` — read-only arrays and string literals;
4. `.bss` — zero-initialized arrays.

The data stack is a separate 1024-byte area; it is not part of CHIP-8 RAM.
Function calls use it for arguments and local variables. The hardware call
stack has 16 entries. Stack overflow, invalid memory access, division by zero,
and writes to protected `.rodata` stop the current run with a runtime fault.

## 14. Where to go next

For a practical learning path, try these in order:

1. Change the first program to draw a different hexadecimal value.
2. Write a function and call it from `main`.
3. Use a `while` loop to process a typed array.
4. Pass an array as `mut` and implement a small algorithm such as sorting.
5. Split a helper into a `.chip` module.
6. Try keyboard input, timers, strings, or virtual-disk operations.
7. Read about safe pointers once array parameters feel familiar.

The [runtime tests](../tests/runtime.test.js) include executable sorting and
RLE examples. For CHIP-8 assembly rather than this language, see the
[assembler guide](./assembler/README.md). Compiler implementation details are
in the [CHIP Language compiler chapter](./chip-language/README.md).
