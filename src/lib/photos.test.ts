import { describe, expect, it } from 'vitest';
import { parseDuration, shuffled } from './photos.svelte';

describe('parseDuration', () => {
  it('reads Google durations', () => {
    expect(parseDuration('5s', 0)).toBe(5000);
    expect(parseDuration('1.5s', 0)).toBe(1500);
    expect(parseDuration('1800s', 0)).toBe(1_800_000);
  });
  it('falls back on anything else', () => {
    expect(parseDuration(undefined, 42)).toBe(42);
    expect(parseDuration('5m', 42)).toBe(42);
  });
});

describe('shuffled', () => {
  it('keeps every item and leaves the original alone', () => {
    const xs = ['a', 'b', 'c', 'd'];
    const out = shuffled(xs, () => 0);
    expect([...out].sort()).toEqual(xs);
    expect(xs).toEqual(['a', 'b', 'c', 'd']);
  });
});
