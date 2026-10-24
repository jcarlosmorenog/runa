import type { Clock, IdGenerator } from '@/domain/ports';

/** RFC 9562 UUIDv7: 48-bit ms timestamp, version 7, variant 10, rest random. */
export function uuidV7(timestampMs: number, random: Uint8Array): string {
  if (random.length < 10) throw new Error('uuidV7 needs 10 random bytes');
  const bytes = new Uint8Array(16);
  let ts = timestampMs;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  bytes.set(random.subarray(0, 10), 6);
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Client-side ids (R24). `randomBytes` is expo-crypto's getRandomBytes in the app. */
export class UuidV7Generator implements IdGenerator {
  constructor(
    private readonly clock: Clock,
    private readonly randomBytes: (count: number) => Uint8Array,
  ) {}

  next(): string {
    return uuidV7(this.clock.now(), this.randomBytes(10));
  }
}
