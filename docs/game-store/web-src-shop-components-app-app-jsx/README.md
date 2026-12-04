# `web/src/shop/components/App/App.jsx`

## Purpose

Catalogue and favorites loading, genre/favorites filtering, modal lifecycle, favorites toggling and action state.

## Detailed flow

The component loads catalogue data and, when supported by the bridge, saved favorite slugs together; an active flag ignores a late result after unmount. Memoized derivations sort programs, count genres, build the filter list, and calculate the favorite set/count. The favorites filter narrows the catalogue independently of genre filters. Favorite toggles update local state immediately and then synchronize with the optional bridge method. A second effect locks page scrolling while details are open and restores it on cleanup; another capture-phase Escape listener closes the dialog. Async save/run actions share busy/error handling. The JSX renders loading/error states, filter controls, cards, an empty-state message and selected details.

## Function/component pages

- [`App`](./functions/app.md)
- [`closeDetails`](./functions/closedetails.md)
- [`finishClosingDetails`](./functions/finishclosingdetails.md)
- [`performAction`](./functions/performaction.md)
- [`handleKeyDown`](./functions/handlekeydown.md)
- [`useState-catalog`](./functions/usestate-catalog.md)
- [`useState-selected-slug`](./functions/usestate-selected-slug.md)
- [`useState-details-closing`](./functions/usestate-details-closing.md)
- [`useState-error`](./functions/usestate-error.md)
- [`useState-busy`](./functions/usestate-busy.md)
- [`useState-filter-genre`](./functions/usestate-filter-genre.md)
- [`useState-favorite-slugs`](./functions/usestate-favorite-slugs.md)
- [`useEffect-catalogue-loading`](./functions/useeffect-catalogue-loading.md)
- [`handleToggleFavorite`](./functions/handletogglefavorite.md)
- [`useMemo-sorted-games`](./functions/usememo-sorted-games.md)
- [`useMemo-genre-counts`](./functions/usememo-genre-counts.md)
- [`useMemo-sorted-genres`](./functions/usememo-sorted-genres.md)
- [`useMemo-favorites-set`](./functions/usememo-favorites-set.md)
- [`useMemo-favorites-count`](./functions/usememo-favorites-count.md)
- [`useEffect-scroll-lock`](./functions/useeffect-scroll-lock.md)
- [`useEffect-escape-close`](./functions/useeffect-escape-close.md)
- [`useMemo-filtered-games`](./functions/usememo-filtered-games.md)

## Dependencies and exact paths

- **File:** `web/src/shop/components/App/App.jsx`
- **Chapter:** [Game store](../README.md)
- **Direct dependencies/data:** React state/effect/memo hooks, `GameCard`, `GameDetails`, bridge methods and styled exports.

## Glossary

- **Entry point:** A module/file that starts or mounts a subsystem.
- **Adapter:** A wrapper that connects two APIs without changing their ownership.
- **State:** Data retained by an object or component between operations.
