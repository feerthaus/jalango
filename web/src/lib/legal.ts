import { OPERATOR } from '@/lib/sitePaths';

/**
 * Operator details shown on the Privacy Policy and Terms. The operator is the
 * registered business behind JalanGo (SSM, Registration of Businesses Act 1956);
 * public information, kept in code so no environment can show a different one.
 * The contact email is set in the host's env (VITE_CONTACT_EMAIL).
 */
function read(v: string | undefined): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

export const LEGAL = {
  operator: OPERATOR.name,
  /** SSM registration number (new format, old format) */
  registration: OPERATOR.registration,
  address: OPERATOR.address,
  contactEmail: read(import.meta.env.VITE_CONTACT_EMAIL),
  lastUpdated: '10 December 2026',
  /** Region of the Supabase project that stores account and community data */
  dataRegion: 'Sydney, Australia (Supabase ap-southeast-2)',
} as const;
