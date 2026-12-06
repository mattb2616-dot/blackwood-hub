import { describe, expect, it } from 'vitest';
import { importKey, newKey, open, seal } from './crypto';

describe('sealing refresh tokens', () => {
  it('round-trips with the same key', async () => {
    const k = await importKey(newKey());
    const box = await seal(k, '1//refresh-token');
    expect(box.startsWith('v1.')).toBe(true);
    expect(box).not.toContain('refresh-token');
    expect(await open(k, box)).toBe('1//refresh-token');
  });
  it('refuses another key, tampering and junk', async () => {
    const k = await importKey(newKey());
    const other = await importKey(newKey());
    const box = await seal(k, 'secret');
    expect(await open(other, box)).toBeNull();
    const flipped = box.slice(0, -2) + (box.at(-2) === 'A' ? 'B' : 'A') + box.at(-1);
    expect(await open(k, flipped)).toBeNull();
    expect(await open(k, 'nonsense')).toBeNull();
  });
  it('rejects a short ENC_KEY', async () => {
    await expect(importKey('abc')).rejects.toThrow();
  });
});
