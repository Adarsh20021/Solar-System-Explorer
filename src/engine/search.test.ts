import { SearchIndex, normalize } from './search';
import { bvToRgb, apparentMagnitude } from './stars';

describe('search', () => {
  const idx = new SearchIndex();
  idx.add({ kind: 'body', ref: 'jupiter', label: 'Jupiter', detail: 'Iuppiter', aliases: [], weight: 10 });
  idx.add({ kind: 'body', ref: 'moon', label: 'Moon', detail: 'Luna', aliases: [], weight: 9 });
  idx.add({ kind: 'star', ref: '0', label: 'Sirius', detail: 'Alpha Canis Majoris', aliases: ['α CMa'], weight: 5 });
  idx.add({ kind: 'star', ref: '3', label: 'Rigil Kentaurus', detail: 'Alpha¹ Centauri', aliases: [], weight: 5 });
  idx.add({ kind: 'constellation', ref: 'CMa', label: 'Canis Major', detail: 'Canis Majoris', aliases: ['Great Dog'], weight: 3 });
  idx.add({ kind: 'smallbody', ref: '12', label: '1P/Halley', detail: 'Halley-type comet', aliases: ['Halley'], weight: 2 });

  it('finds Latin names', () => {
    expect(idx.search('iupp')[0].ref).toBe('jupiter');
    expect(idx.search('Luna')[0].ref).toBe('moon');
  });
  it('finds stars by Bayer designation with genitive, ignoring superscripts', () => {
    expect(idx.search('alpha canis')[0].label).toBe('Sirius');
    expect(idx.search('Alpha Centauri')[0].label).toBe('Rigil Kentaurus');
    expect(idx.search('α CMa')[0].label).toBe('Sirius');
  });
  it('finds constellations by meaning and comets by short name', () => {
    expect(idx.search('great dog')[0].ref).toBe('CMa');
    expect(idx.search('halley')[0].label).toBe('1P/Halley');
  });
  it('normalizes accents and Greek', () => {
    expect(normalize('Boötes')).toBe('bootes');
    expect(normalize('β Ori')).toBe('beta ori');
  });
});

describe('star physics', () => {
  it('the Sun (M = 4.83) would be magnitude ~4.8 from 10 pc', () => {
    expect(apparentMagnitude(4.83, 10)).toBeCloseTo(4.83, 6);
  });
  it('B−V colours: hot stars blue, cool stars red', () => {
    const [rb, , bb] = bvToRgb(-0.3);
    const [rr, , br] = bvToRgb(1.8);
    expect(bb).toBeGreaterThan(rb * 0.9);
    expect(rr).toBeGreaterThan(br);
  });
});
