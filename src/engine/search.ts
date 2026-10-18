/**
 * Search index over everything in the app: Sun, planets, moons, dwarf planets,
 * spacecraft, asteroids, comets, stars (proper names and Bayer/Flamsteed
 * designations with Latin genitives) and constellations (Latin, genitive, English).
 */
export type SearchKind = 'body' | 'spacecraft' | 'smallbody' | 'star' | 'constellation';

export type SearchEntry = {
  kind: SearchKind;
  /** Body id, spacecraft id, or catalogue index as a string. */
  ref: string;
  label: string;
  /** Secondary line (Latin name, designation, class…). */
  detail: string;
  /** Alternative names, matched but not displayed as the label. */
  aliases: string[];
  /** Larger = more prominent; used to rank equal matches. */
  weight: number;
};

const GREEK_LETTERS: Record<string, string> = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'epsilon', ζ: 'zeta', η: 'eta', θ: 'theta',
  ι: 'iota', κ: 'kappa', λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', ο: 'omicron', π: 'pi', ρ: 'rho',
  σ: 'sigma', τ: 'tau', υ: 'upsilon', φ: 'phi', χ: 'chi', ψ: 'psi', ω: 'omega',
};
const SUP: Record<string, string> = { '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' };

/** Lower-case, strip accents, spell out Greek letters, flatten superscripts. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[α-ω]/g, (c) => GREEK_LETTERS[c] ?? c)
    .replace(/[¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => SUP[c])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Indexed = { entry: SearchEntry; keys: string[] };

export class SearchIndex {
  private items: Indexed[] = [];

  add(entry: SearchEntry): void {
    const keys = [entry.label, entry.detail, ...entry.aliases].filter(Boolean).map(normalize);
    // "Alpha¹ Centauri" should also match "alpha centauri".
    for (const k of [...keys]) {
      const noDigits = k.replace(/([a-z])\d\b/g, '$1');
      if (noDigits !== k) keys.push(noDigits);
    }
    this.items.push({ entry, keys });
  }

  get size(): number {
    return this.items.length;
  }

  search(query: string, limit = 10): SearchEntry[] {
    const q = normalize(query);
    if (!q) return [];
    const words = q.split(' ');
    const scored: { e: SearchEntry; s: number }[] = [];
    for (const { entry, keys } of this.items) {
      let best = 0;
      for (const k of keys) {
        let s = 0;
        if (k === q) s = 100;
        else if (k.startsWith(q)) s = 80;
        else if (k.split(' ').some((w) => w.startsWith(q))) s = 60;
        else if (words.length > 1 && words.every((w) => k.split(' ').some((kw) => kw.startsWith(w)))) s = 50;
        else if (q.length >= 3 && k.includes(q)) s = 30;
        if (s > best) best = s;
      }
      if (best > 0) scored.push({ e: entry, s: best + entry.weight });
    }
    scored.sort((a, b) => b.s - a.s || a.e.label.length - b.e.label.length);
    return scored.slice(0, limit).map((x) => x.e);
  }
}
