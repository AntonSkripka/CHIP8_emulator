# `handleToggleFavorite`

**Source:** `web/src/shop/components/App/App.jsx` · **Declaration:** `useCallback((slug) => ..., [bridge])`

## Essence

Toggles a game's favorite status and synchronizes it with the bridge.

## Contract

- **Input:** A game slug.
- **Output:** No immediate value; the optional bridge operation completes asynchronously.
- **Side effects:** Optimistically updates `favoriteSlugs`; calls `bridge.toggleFavorite(slug)` when available, replaces local state with its result on success, and logs persistence errors.

## Deep explanation

The callback first uses a functional state update to remove an existing slug or append a new one, so the control responds without waiting for storage. If the bridge exposes `toggleFavorite`, its Promise reconciles local state to the persisted list. Errors are logged, but the optimistic state is not rolled back. `useCallback` keeps the handler stable until `bridge` changes.

## Potential weak points

Overlapping toggles can race: bridge responses may settle out of order and overwrite a newer local list. A missing bridge method leaves favorites only in component state for the current mount.

## Glossary

- **Optimistic update:** Showing a change before its persistence has succeeded.
- **Reconcile:** Bringing local state back in line with a result from another layer.
- **Promise:** A JavaScript object representing asynchronous completion.
