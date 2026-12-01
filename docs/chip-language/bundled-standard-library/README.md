# `web/src/compiler/bundled_standard_library.js`

## Responsibility

Loads the `.chip` standard-library sources bundled with the web application so compiler imports can resolve without disk I/O.

## Functions

- [`loadBundledStandardLibrary`](./loadbundledstandardlibrary.md)

## Terms

- **Bundled asset:** A file included in the application build rather than fetched at runtime.
- **Glob import:** A Vite build-time operation that collects matching files.
