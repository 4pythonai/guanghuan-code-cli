export type TurnStartTime = number

// Restoration: these constants were referenced by filePersistence.ts but the
// original types module was not recovered. Values follow upstream semantics;
// the feature only activates for remote sandbox sessions.
export const OUTPUTS_SUBDIR = 'outputs'
export const FILE_COUNT_LIMIT = 20
export const DEFAULT_UPLOAD_CONCURRENCY = 5
