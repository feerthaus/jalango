/**
 * Response types the Netlify Function must send base64-encoded. serverless-http
 * treats everything else as text, which would corrupt the image proxy's bytes.
 */
export const BINARY_CONTENT_TYPES = ['image/jpeg', 'image/webp'];
