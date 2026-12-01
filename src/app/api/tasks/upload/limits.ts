/** Shared limits for chunked task-attachment uploads. */

// Each request must stay under Vercel's ~4.5 MB body limit. Drive needs
// chunks in multiples of 256 KB (except the last one): 3 MB = 12 × 256 KB.
export const UPLOAD_CHUNK_BYTES = 3 * 1024 * 1024;

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
