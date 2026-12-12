# Modules

Phase 02 defines provider-neutral storage interfaces and a small server-oriented chapter service in `storage/`. In-memory adapters live in `tests/support/` only. No app route imports the prototype. Future module boundaries: auth, library, reader, translation, search, storage, security, backup, system. Avoid unused implementation and production mock fallbacks.
