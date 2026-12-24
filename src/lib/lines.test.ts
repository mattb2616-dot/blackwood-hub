import { describe, expect, it } from 'vitest';
import { listLines } from './lines';

describe('listLines', () => {
  it('makes one item per line, in order, skipping blank lines', () => {
    expect(listLines('Bake bread\r\n\r\n  Set table \nFinish trifle\n')).toEqual(['Bake bread', 'Set table', 'Finish trifle']);
    expect(listLines(' \n ')).toEqual([]);
  });
  it('takes bullets, tick boxes and numbering off a pasted list', () => {
    expect(listLines('- Bake bread\n• Set table\n3. Finish trifle\n[ ] Reduce pork\n- [x] Empty recycling')).toEqual([
      'Bake bread',
      'Set table',
      'Finish trifle',
      'Reduce pork',
      'Empty recycling'
    ]);
  });
  it('keeps amounts, and leaves a single item as typed', () => {
    expect(listLines('2 pints of milk\n1.5kg flour\n7up')).toEqual(['2 pints of milk', '1.5kg flour', '7up']);
    expect(listLines('- 5 eggs')).toEqual(['- 5 eggs']);
  });
});
