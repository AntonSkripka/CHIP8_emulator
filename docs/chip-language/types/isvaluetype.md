# `isValueType`

## 1. Essence

Checks whether a type can be passed or stored as a language value.

## 2. Contract

- **Input:** Candidate type name.
- **Output:** Boolean for scalar types or `string`.
- **Side effects:** None.

## 3. Under the hood

The predicate extends scalar recognition with the language's string type; pointers are represented through a separate type predicate.

## 4. Potential weak points

This classification does not establish that a specific value fits in the type or that pointer operations are safe.

## Terms

- **Classification:** Assigning an item to a defined category.
- **String:** A sequence of text bytes.
