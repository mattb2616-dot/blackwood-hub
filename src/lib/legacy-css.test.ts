import { describe, expect, it } from 'vitest';
import { flexGapCss, legacyCss } from '../../legacy-css';

describe('stylesheets for old browsers', () => {
  it('removes what old browsers reject', () => {
    expect(legacyCss('li.a .t:where(.a){inset:0}')).toBe('li.a .t.a{top:0;right:0;bottom:0;left:0}');
    expect(legacyCss('dialog{width:min(560px,94vw);max-height:90dvh}')).toBe('dialog{width:94vw;max-width:560px;max-height:90vh}');
    expect(legacyCss('h{padding:max(12px, env(safe-area-inset-top)) 16px 12px}')).toBe('h{padding:12px 16px 12px}');
    expect(legacyCss('.c{font-size:clamp(40px,6vw,64px)}')).toBe('.c{font-size:40px}');
    expect(legacyCss('.c{font-size:max(40px,min(6vw,64px))}')).toBe('.c{font-size:40px}');
    expect(legacyCss('main{gap:12px;display:grid}')).toBe('main{grid-gap:12px;gap:12px;display:grid}');
  });
  it('turns flex gaps into margins, but leaves grids alone', () => {
    expect(flexGapCss('.r{gap:8px 20px;display:flex}.c{flex-direction:column;gap:8px;display:flex}.g{gap:9px;display:grid}')).toBe(
      '.r>*+*{margin-left:20px}.c>*+*{margin-top:8px}'
    );
  });
});
