# Native Rattle, crate by crate

A crate's root is plain Rattle. A module that isn't converted yet says `#![dialect(Rust)]`.

- Where a proof is short, the operator stays and the proof is given. Otherwise the code uses a checked operation:
  `get(..).expect("why it's there")` or `checked_add(..)`, which stop the program as the dialect's checks did.
- `saturating_` and `wrapping_` are only for numbers that can't reach the limit, or where the format wraps.
- A function that does IO says `#[unconfined]`, and so does whatever calls it.
- What the library can't do is a C function in the crate's `c` folder. Each is safe whatever it's given, so its
  callers have nothing to prove; what it does is trusted, and a verdict lists it as an axiom.
- Numbers that JavaScript keeps in floats stay integers for as long as they are whole.
