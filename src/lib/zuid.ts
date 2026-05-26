const ZUID_CHARS = 'bcdfghjklmnpqrstvwxz0123456789';
const MIN_RANDOM_HASH_LENGTH = 5;
const MAX_RANDOM_HASH_LENGTH = 15;
const ZUID_EPOCH_SECONDS = 1420070400; // January 1, 2015 UTC

export const ZUID_PREFIX = {
  RESOURCE: 0,
  MEDIA_BIN: 1,
  MEDIA_FOLDER: 2,
  MEDIA_FILE: 3,
  MEDIA_FILE_MODIFIED: 4,
  USER: 5,
  SITE_CONTENT_SET: 6,
  SITE_CONTENT_ITEM: 7,
  SITE: 8,
  SITE_CONTENT_ITEM_VERSION: 9,
  SITE_RESOURCE: 10,
  SITE_VIEW: 11,
  SITE_FIELD: 12,
  SITE_STYLE_VARIABLE: 13,
  SITE_BLUEPRINT: 14,
  AUDIT_LOG_ENTRY: 15,
  SITE_LINK: 17,
  PUBLISH_RECORD: 18,
  SITE_REDIRECT: 19,
  SITE_REDIRECT_MODIFIER: 20,
  SITE_SETTING: 29,
  WEBHOOK: 40,
  API_TOKEN: 55,
  API_TOKEN_USER: 55,
  PVL_TEMPLATE_FILE: 56,
  pvl_template_file: 56,
  CHAT: 100,
  PROMPT: 101
} as const;

type ZuidPrefixValue = (typeof ZUID_PREFIX)[keyof typeof ZUID_PREFIX];
export type ZuidPrefixInput = ZuidPrefixValue | number | `${number}`;

export function generateZuid(prefix: ZuidPrefixInput, randomHashLength = 6) {
  if (
    !Number.isInteger(randomHashLength) ||
    randomHashLength < MIN_RANDOM_HASH_LENGTH ||
    randomHashLength > MAX_RANDOM_HASH_LENGTH
  ) {
    throw new Error(
      `randomHashLength must be an integer between ${MIN_RANDOM_HASH_LENGTH} and ${MAX_RANDOM_HASH_LENGTH}`
    );
  }

  const normalizedPrefix = String(prefix).trim();
  if (!/^[0-9]+$/.test(normalizedPrefix)) {
    throw new Error('prefix must be a numeric ZUID prefix.');
  }

  const timestampPart = Math.floor(Date.now() / 1000 - ZUID_EPOCH_SECONDS).toString(16);
  let randomPart = '';

  for (let i = 0; i < randomHashLength; i += 1) {
    randomPart += ZUID_CHARS[Math.floor(Math.random() * ZUID_CHARS.length)];
  }

  return `${normalizedPrefix}-${timestampPart}-${randomPart}`;
}

export function matchesZuidPrefix(zuid: string, prefix: ZuidPrefixInput) {
  const [candidatePrefix] = String(zuid).split('-');
  return candidatePrefix === String(prefix);
}

export function isValidZuid(value: unknown): value is string {
  if (typeof value !== 'string') return false;

  const zuid = value.trim();
  if (zuid.length < 5 || zuid.length > 50) return false;

  return /^([0-9]+)-([a-f0-9]+)-([a-z0-9]+)$/.test(zuid);
}
