# `web/styles/themes.css`

## Purpose

Theme-specific values for mono, green, amber and blue palettes.

## Detailed flow

The stylesheet defines the initial root tokens and overrides them under `:root[data-theme="mono"]`, `"green"`, `"amber"` and `"blue"`. Each palette supplies background/surface/text/accent/border/shadow and glow values; green is the default when no theme attribute is present. Each palette also defines `--shop-image-filter`, consumed by game-card and game-details preview images. The separate `data-gif-color-mode="original"` override sets that filter to `none`, while `theme` mode leaves the active palette filter in place. JavaScript sets the root `data-theme` and `data-gif-color-mode` attributes; CSS resolves the actual values.

## Function/component pages

- No functions are defined in this file.

## Dependencies and exact paths

- **File:** `web/styles/themes.css`
- **Chapter:** [Themes and styles](../README.md)
- **Direct dependencies/data:** Root `data-theme` names written by `ThemeManager` in `web/src/themes/theme_manager.js`; `data-gif-color-mode` is written by `web/src/ui/terminal_shell.js`. The image filter is consumed by `web/src/shop/components/GameCard/GameCard.styled.jsx` and `web/src/shop/components/GameDetails/GameDetails.styled.jsx`.

## Glossary

- **Entry point:** A module/file that starts or mounts a subsystem.
- **Adapter:** A wrapper that connects two APIs without changing their ownership.
- **State:** Data retained by an object or component between operations.
