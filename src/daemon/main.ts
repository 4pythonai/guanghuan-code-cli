/**
 * Stub for a module file missing from the restored source tree. The original
 * dynamic import() sites treat a failed load as "feature unavailable" (they
 * are conditionally loaded / wrapped in try-catch). This empty module keeps
 * `bun build --compile` resolving while preserving that behavior.
 */
export default {}
