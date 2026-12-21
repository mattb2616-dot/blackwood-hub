/** A random id. crypto.randomUUID is missing in older browsers, such as the one on a Samsung fridge. */
export function randomId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}
