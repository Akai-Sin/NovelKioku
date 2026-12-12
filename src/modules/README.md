# Modules

Phase 02 defines provider-neutral storage interfaces and a small server-oriented chapter service in `storage/`. In-memory adapters live in `tests/support/` only. No app route imports the prototype. Future module boundaries: auth, library, reader, translation, search, storage, security, backup, system. Avoid unused implementation and production mock fallbacks.


## Dependency boundaries

Core feature code can import its own feature and lower shared utilities; it cannot import presentation, infrastructure, other features or unreviewed external packages. Current server-oriented core may use Node built-ins. Shared utilities cannot import higher layers. The temporary Phase 02 isolation rule keeps storage out of all other application source until reviewed provider and authorization integration. The TypeScript AST test scans source imports, reexports, import types and literal dynamic imports/require; see docs/architecture-standard.md. Document new public contracts and dependency exceptions before expanding the policy.
