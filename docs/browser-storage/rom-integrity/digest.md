# `digest`

## 1. Essence

Computes a SHA-256 digest using the supplied Web Crypto API.

## 2. Contract

- **Input:** Bytes and crypto API exposing `subtle.digest`.
- **Output:** Promise resolving to digest bytes as `Uint8Array`.
- **Side effects:** Performs asynchronous cryptographic work.

## 3. Under the hood

Calls `subtle.digest('SHA-256', bytes)` and wraps the resulting buffer in a typed array.

## 4. Potential weak points

The required crypto capability is checked by the public verifier; failures propagate to its caller.

## Terms

- **Digest:** Fixed-size hash output.
- **Web Crypto:** Browser cryptography API.
