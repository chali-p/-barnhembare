// Deterministic 1-minute Time-Based Token for BARNHEM Live Dynamic Kid Check-in QR.
// Both the senior's live QR screen and the scanning kid's browser derive the exact
// same 6-character token from the current 1-minute UTC epoch slot without needing
// extra Firestore writes every minute.

const DYNAMIC_QR_SECRET = 'BARNHEM_2026_LIVE_QR_KIDS_SECRET_9483_V1';
const TOKEN_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 unambiguous chars
const SLOT_DURATION_MS = 60_000;
const PREVIOUS_SLOT_GRACE_SECONDS = 25; // Allow up to 25s grace when scanning near minute rollover
const NEXT_SLOT_SKEW_START_SECOND = 40; // Allow up to 20s ahead if kiosk clock is slightly fast

export const KID_DYNAMIC_QR_BASE_URL = 'https://barnhembare-line.vercel.app/';

export function getDynamicQrSlot(nowMs = Date.now()): number {
  return Math.floor(nowMs / SLOT_DURATION_MS);
}

export function getDynamicQrSecondsRemaining(nowMs = Date.now()): number {
  const secIntoSlot = Math.floor((nowMs % SLOT_DURATION_MS) / 1000);
  return Math.max(1, 60 - secIntoSlot);
}

function hashString32(input: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
  }
  h ^= h >>> 16;
  return h >>> 0;
}

export function computeDynamicQrToken(slot: number): string {
  const payloadA = `${DYNAMIC_QR_SECRET}:A:${slot}`;
  const payloadB = `${DYNAMIC_QR_SECRET}:B:${slot * 31 + 17}`;
  let h1 = hashString32(payloadA, 0x811c9dc5);
  let h2 = hashString32(payloadB, 0x9e3779b9);

  let token = '';
  for (let i = 0; i < 6; i++) {
    const combined = i % 2 === 0 ? h1 : h2;
    token += TOKEN_ALPHABET[combined % TOKEN_ALPHABET.length];
    if (i % 2 === 0) {
      h1 = Math.imul(h1 ^ (h2 >>> 5), 0x45d9f3b) >>> 0;
    } else {
      h2 = Math.imul(h2 ^ (h1 >>> 7), 0x27d4eb2d) >>> 0;
    }
  }
  return token;
}

export function buildDynamicKidCheckinUrl(
  nowMs = Date.now(),
  baseUrl = KID_DYNAMIC_QR_BASE_URL
): {
  url: string;
  token: string;
  slot: number;
  secondsRemaining: number;
} {
  const slot = getDynamicQrSlot(nowMs);
  const token = computeDynamicQrToken(slot);
  const secondsRemaining = getDynamicQrSecondsRemaining(nowMs);
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return {
    url: `${cleanBase}?checkin=kid&token=${token}`,
    token,
    slot,
    secondsRemaining,
  };
}

export function validateDynamicQrToken(
  rawToken: string | null | undefined,
  nowMs = Date.now()
): { valid: boolean; reason?: 'missing' | 'expired' } {
  const clean = (rawToken || '').trim().toUpperCase();
  if (!clean) {
    return { valid: false, reason: 'missing' };
  }

  const currentSlot = getDynamicQrSlot(nowMs);
  const secIntoSlot = Math.floor((nowMs % SLOT_DURATION_MS) / 1000);

  if (clean === computeDynamicQrToken(currentSlot)) {
    return { valid: true };
  }

  // Grace period up to 25 seconds after the minute rolls over
  if (
    secIntoSlot < PREVIOUS_SLOT_GRACE_SECONDS &&
    clean === computeDynamicQrToken(currentSlot - 1)
  ) {
    return { valid: true };
  }

  // Minor forward clock-skew tolerance up to 20 seconds before minute rollover
  if (
    secIntoSlot >= NEXT_SLOT_SKEW_START_SECOND &&
    clean === computeDynamicQrToken(currentSlot + 1)
  ) {
    return { valid: true };
  }

  return { valid: false, reason: 'expired' };
}

/**
 * Generates an unambiguous 8-character uppercase alphanumeric token
 * for the Creator-controlled persistent stay-put check-in QR code.
 * Guaranteed to match Firestore rule regex `^[A-Z0-9]{6,12}$`.
 */
export function generateManualPersistentToken(previousToken = ''): string {
  const prevClean = previousToken.trim().toUpperCase();
  for (let attempt = 0; attempt < 10; attempt++) {
    let token = '';
    const randBytes = new Uint32Array(8);
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.getRandomValues === 'function'
    ) {
      crypto.getRandomValues(randBytes);
    } else {
      for (let i = 0; i < 8; i++) {
        randBytes[i] = Math.floor(Math.random() * 0xffffffff);
      }
    }
    for (let i = 0; i < 8; i++) {
      token += TOKEN_ALPHABET[randBytes[i] % TOKEN_ALPHABET.length];
    }
    if (token !== prevClean) return token;
  }
  return `P${Date.now().toString(36).toUpperCase().slice(-7)}`;
}

export function buildPersistentKidCheckinUrl(
  manualToken: string,
  baseUrl = KID_DYNAMIC_QR_BASE_URL
): string {
  const cleanBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanToken = manualToken.trim().toUpperCase();
  return `${cleanBase}?checkin=kid&ptoken=${cleanToken}`;
}

