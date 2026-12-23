# Native Rattle, crate by crate

A crate's root is plain Rattle. A module that isn't converted yet says `#![dialect(Rust)]`.

- Where a proof is short, the operator stays and the proof is given. Otherwise the code uses a checked operation:
  `get(..).expect("why it's there")` or `checked_add(..)`, which stop the program as the dialect's checks did.
- `saturating_` and `wrapping_` are only for numbers that can't reach the limit, or where the format wraps.
