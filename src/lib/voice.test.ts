import { describe, expect, it } from 'vitest';
import { parseVoice } from './voice';

describe('parseVoice', () => {
  it('adds to shopping by default', () => {
    expect(parseVoice('Add milk to the shopping list')).toEqual({ list: 'shop', title: 'Milk' });
    expect(parseVoice('add bread')).toEqual({ list: 'shop', title: 'Bread' });
    expect(parseVoice('please add some eggs to my list.')).toEqual({ list: 'shop', title: 'Eggs' });
  });
  it('routes jobs and to-dos', () => {
    expect(parseVoice('Put book the MOT on the jobs list')).toEqual({ list: 'jobs', title: 'Book the mot' });
    expect(parseVoice('add clean the car to my to do list')).toEqual({ list: 'jobs', title: 'Clean the car' });
    expect(parseVoice('add clean the car to my to-dos')).toEqual({ list: 'jobs', title: 'Clean the car' });
    expect(parseVoice('add clean the car to the to dos')).toEqual({ list: 'jobs', title: 'Clean the car' });
  });
  it('ignores empty phrases', () => {
    expect(parseVoice('')).toBeNull();
    expect(parseVoice('add to the shopping list')).toBeNull();
  });
});
