# `tests/memory-map.test.js`

## Purpose

Checks observable memory-map rendering behavior, including changed bytes and marker updates.

## Coverage

The tests use a fake canvas and memory view to validate draw calls and cached-state behavior without launching a browser.

## Terms

- **Fake canvas:** Test double recording drawing operations.
- **Snapshot:** Retained memory copy used to detect changes.
