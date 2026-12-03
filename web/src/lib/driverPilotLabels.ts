import type { Msg } from '@/lib/i18n';
import type { DriverDocKind, DriverStatus, PilotErrorCode } from '@/services/ridePilotService';

export const DRIVER_DOC_LABEL: Record<DriverDocKind, Msg> = {
  ic: { ms: 'Kad pengenalan (MyKad)', en: 'Identity card (MyKad)' },
  licence: { ms: 'Lesen memandu', en: 'Driving licence' },
  psv: { ms: 'Lesen PSV (e-hailing)', en: 'PSV licence (e-hailing)' },
  evp: { ms: 'Permit kenderaan e-hailing (EVP)', en: 'E-hailing vehicle permit (EVP)' },
  vehicle_grant: { ms: 'Geran kenderaan', en: 'Vehicle registration (grant)' },
  insurance: { ms: 'Insurans kenderaan (perlindungan e-hailing)', en: 'Vehicle insurance (e-hailing cover)' },
  puspakom: { ms: 'Pemeriksaan PUSPAKOM (jika ada)', en: 'PUSPAKOM inspection (if any)' },
  other: { ms: 'Lain-lain', en: 'Other' },
};

export const DRIVER_STATUS_LABEL: Record<DriverStatus, { text: Msg; tone: string }> = {
  pending: { text: { ms: 'Menunggu semakan', en: 'Waiting for review' }, tone: 'bg-amber-400/20 text-amber-800 dark:text-amber-200' },
  needs_info: { text: { ms: 'Perlu maklumat tambahan', en: 'More information needed' }, tone: 'bg-sky-500/15 text-sky-800 dark:text-sky-200' },
  approved: { text: { ms: 'Diluluskan', en: 'Approved' }, tone: 'bg-jade-500/15 text-jade-800 dark:text-jade-200' },
  rejected: { text: { ms: 'Ditolak', en: 'Rejected' }, tone: 'bg-red-500/15 text-red-800 dark:text-red-200' },
  suspended: { text: { ms: 'Digantung', en: 'Suspended' }, tone: 'bg-red-500/15 text-red-800 dark:text-red-200' },
};

export const PILOT_ERROR: Record<PilotErrorCode, Msg> = {
  expired: { ms: 'Lesen, permit dan insurans mesti masih sah (tarikh tamat selepas hari ini).', en: 'Licences, permit and insurance must still be valid (expiry after today).' },
  missing_docs: { ms: 'Dokumen wajib belum lengkap.', en: 'Required documents are missing.' },
  missing_qr: { ms: 'Pemandu belum memuat naik DuitNow QR (bank atau e-wallet).', en: 'The driver has not uploaded a DuitNow QR (bank or e-wallet) yet.' },
  pilot_full: { ms: 'Rintis sudah penuh (had pemandu diluluskan dicapai).', en: 'The pilot is full (approved driver limit reached).' },
  outside_zone: { ms: 'Lokasi di luar kawasan rintis.', en: 'The location is outside the pilot area.' },
  suspended: { ms: 'Akaun pemandu ini digantung. Hubungi JalanGo melalui Profil → Maklum balas.', en: 'This driver account is suspended. Contact JalanGo via Profile → Feedback.' },
  invalid: { ms: 'Semak semula maklumat (nombor telefon, plat dan tarikh).', en: 'Check the details again (phone number, plate and dates).' },
  auth: { ms: 'Sila log masuk semula.', en: 'Please sign in again.' },
  network: { ms: 'Tiada sambungan. Cuba lagi.', en: 'No connection. Try again.' },
  other: { ms: 'Tidak berjaya. Cuba lagi.', en: 'That didn’t work. Try again.' },
};
