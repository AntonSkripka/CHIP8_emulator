# `web/src/compiler/types.js`

## Responsibility

Defines type predicates, pointer-name construction, pointee extraction, and storage widths shared by compiler analysis and code generation.

## Functions

- [`pointerType`](./pointertype.md)
- [`isPointerType`](./ispointertype.md)
- [`pointerPointeeType`](./pointerpointeetype.md)
- [`isScalarType`](./isscalartype.md)
- [`isValueType`](./isvaluetype.md)
- [`valueTypeWidth`](./valuetypewidth.md)

## Terms

- **Pointer:** A value referring to a numeric value stored elsewhere.
- **Pointee:** The value type referenced by a pointer.
- **Storage width:** Number of bytes reserved for a value.
