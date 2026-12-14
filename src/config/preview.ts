// Set only by the separately packaged index.preview.js entry point.
export const PREVIEW_MODE = (globalThis as typeof globalThis & { __VIRAL_PREVIEW__?: boolean }).__VIRAL_PREVIEW__ === true;
export const PREVIEW_API_URL = 'http://localhost:4100';
