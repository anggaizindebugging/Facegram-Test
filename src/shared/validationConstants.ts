// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const FACEGRAM_LIMITS = {
  UID_MAX: 128,
  UID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  FULL_NAME_MIN: 2,
  FULL_NAME_MAX: 80,
  USERNAME_MIN: 3,
  USERNAME_MAX: 24,
  USERNAME_PATTERN: /^[a-z0-9_.]{3,24}$/,
  BIO_MAX: 160,
  AVATAR_URL_MAX: 500,
  CAPTION_MAX: 1000,
  MAX_ATTACHMENTS: 4,
  MAX_ATTACHMENT_LENGTH: 260000,
} as const;

export function validateProfileSetupInput(input: {
  full_name: string;
  username: string;
  bio: string;
}): {
  valid: boolean;
  errors: Record<string, string>;
  normalized: { full_name: string; username: string; bio: string };
} {
  const full_name = input.full_name.trim();
  const username = input.username.trim().toLowerCase();
  const bio = input.bio.trim();
  const errors: Record<string, string> = {};

  if (
    full_name.length < FACEGRAM_LIMITS.FULL_NAME_MIN ||
    full_name.length > FACEGRAM_LIMITS.FULL_NAME_MAX
  ) {
    errors.full_name = `Nama lengkap harus ${FACEGRAM_LIMITS.FULL_NAME_MIN}–${FACEGRAM_LIMITS.FULL_NAME_MAX} karakter.`;
  }

  if (
    username.length < FACEGRAM_LIMITS.USERNAME_MIN ||
    username.length > FACEGRAM_LIMITS.USERNAME_MAX ||
    !FACEGRAM_LIMITS.USERNAME_PATTERN.test(username)
  ) {
    errors.username =
      'Username harus 3–24 karakter (huruf kecil, angka, titik, atau garis bawah).';
  }

  if (bio.length > FACEGRAM_LIMITS.BIO_MAX) {
    errors.bio = `Bio maksimal ${FACEGRAM_LIMITS.BIO_MAX} karakter.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized: { full_name, username, bio },
  };
}

export function sanitizePostCaption(rawCaption: string): string {
  return rawCaption.trim().slice(0, FACEGRAM_LIMITS.CAPTION_MAX);
}

export function isValidFirestoreAttachmentUrl(url: string): boolean {
  if (!url || url.length > FACEGRAM_LIMITS.MAX_ATTACHMENT_LENGTH) {
    return false;
  }
  return (
    /^https:\/\/.+/.test(url) ||
    /^\/src\/assets\/.+/.test(url) ||
    /^\/assets\/.+/.test(url) ||
    /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)
  );
}
