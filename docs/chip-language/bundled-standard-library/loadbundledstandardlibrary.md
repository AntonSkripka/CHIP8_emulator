# `loadBundledStandardLibrary`

## 1. Essence

Returns the bundled CHIP Language library sources indexed by filename.

## 2. Contract

- **Input:** None.
- **Output:** A `Map` from `.chip` filenames to source text.
- **Side effects:** None at runtime; Vite includes matching source files in the application bundle.

## 3. Under the hood

An eager raw glob import collects every `./stdlib/*.chip` file. The loader removes directory prefixes and constructs a `Map`, which the compiler's module loader can query by import name.

## 4. Potential weak points

The glob is constrained to one directory level and filenames are used as map keys; duplicate basenames or nested modules would require a path-aware key scheme.

## Terms

- **Eager import:** Loading a matched resource as part of the current module.
- **Raw import:** Importing a file's text instead of executing it as code.
