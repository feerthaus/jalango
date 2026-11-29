import { env } from '@/lib/config';

/**
 * Public photo through the JalanGo API image proxy: the URL carries only the
 * photo's (or accident record's) own id. The server checks it is approved and
 * streams the image from the private bucket, so no storage path (which can
 * hold an account id) ever reaches the browser.
 */
export function publicPhotoUrl(kind: 'listing-photo' | 'accident-photo', id: string): string {
  return `${env.apiBaseUrl}/api/media/${kind}/${encodeURIComponent(id)}`;
}
