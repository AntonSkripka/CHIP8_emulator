# `web/src/compiler/stdlib.js`

## Purpose

Describes compiler-lowered built-ins for `disk`, `screen`, `keypad`, and `timers`.

## Workflow

`createBuiltinModules` builds signatures for file payload/metadata operations, screen clearing/drawing, key queries, and timer reads/writes. The compiler lowers calls to development-profile instructions or checked VFS request blocks. `arrayParameter` builds shared array descriptors, and `isBuiltinModule` recognizes modules that do not need filesystem loading.

## Function and method pages

- [arrayParameter](./arrayParameter.md)
- [createBuiltinModules](./createBuiltinModules.md)
- [isBuiltinModule](./isBuiltinModule.md)

## Terms

- **Token:** A classified unit of source text.
- **AST:** The tree produced by parsing source code.
- **Span:** A source coordinate carried through diagnostics and code generation.
