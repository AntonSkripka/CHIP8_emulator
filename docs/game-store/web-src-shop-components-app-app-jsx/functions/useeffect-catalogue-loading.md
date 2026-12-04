# `useEffect-catalogue-loading`

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `useEffect(() => Promise.all([bridge.loadCatalog(), bridge.loadFavorites?.() ?? Promise.resolve([])]).then(...), [bridge])`

## Essence

Loads catalogue metadata and optional saved favorite slugs when the bridge changes, ignoring completion after the component unmounts.

## Contract

- **Input:** `bridge` prop; performs catalog and optional favorites Promise requests and returns cleanup.
- **Output:** No rendered value; React runs the effect after commit and returns a cleanup that sets `active = false`.
- **Side effects:** Starts `bridge.loadCatalog()` and, if present, `bridge.loadFavorites()` in parallel; may set catalog, favorite-slug or error state. Cleanup blocks late state writes but does not abort either request.

## Deep explanation

An `active` closure flag prevents a late Promise result/error from setting state after cleanup. `Promise.all` waits for both requests; if the bridge does not expose `loadFavorites`, a resolved empty list is used. A rejection from either request enters the shared catch path, logs the failure, and sets the catalog error message.

## Potential weak points

Cleanup only flips the `active` flag; it prevents stale state updates but does not abort the underlying requests. Because the requests are combined with `Promise.all`, a favorites-loading failure also prevents successful catalog data from being committed.

## Glossary

- **DOM:** The browser's in-memory representation of HTML.
- **Callback:** A function supplied for another part of the program to invoke.
- **State:** Values retained between calls or renders.
