import { useEffect, useMemo, useRef, useState } from 'react';
import { BODIES, BODY_BY_ID } from '../data/bodies';
import { SPACECRAFT } from '../engine/spacecraft';
import { SearchIndex, type SearchEntry } from '../engine/search';
import { onCatalog, getCatalog, CLASS_INFO } from '../engine/smallbodies';
import { onStars, getStars, getConstellations } from '../engine/stars';
import { store } from './appStore';

const KIND_LABEL: Record<SearchEntry['kind'], string> = {
  body: 'Body', spacecraft: 'Spacecraft', smallbody: 'Small body', star: 'Star', constellation: 'Constellation',
};

function buildIndex(): SearchIndex {
  const idx = new SearchIndex();
  for (const b of BODIES) {
    const weight = b.type === 'star' ? 20 : b.type === 'planet' ? 15 : b.type === 'dwarf-planet' ? 10 : 8;
    const parent = b.parent && b.type === 'moon' ? ` · moon of ${BODY_BY_ID.get(b.parent)!.name}` : '';
    idx.add({ kind: 'body', ref: `body:${b.id}`, label: b.name, detail: `${b.latinName}${parent}`, aliases: [b.latinName], weight });
  }
  for (const s of SPACECRAFT) idx.add({ kind: 'spacecraft', ref: `sc:${s.id}`, label: s.name, detail: 'Spacecraft', aliases: s.id === 'jwst' ? ['JWST', 'Webb'] : [], weight: 9 });
  const stars = getStars();
  if (stars) {
    for (const c of getConstellations()) {
      idx.add({ kind: 'constellation', ref: `con:${c.abbr}`, label: c.name, detail: `${c.genitive} · the ${c.english}`, aliases: [c.genitive, c.english, c.abbr], weight: 5 });
    }
    for (let k = 0; k < stars.count; k++) {
      const named = !!stars.name[k];
      idx.add({
        kind: 'star',
        ref: `star:${k}`,
        label: named ? stars.name[k] : stars.designation[k],
        detail: named ? stars.designation[k] : `Star in ${stars.con[k] || 'the sky'}`,
        aliases: stars.hip[k] ? [`HIP ${stars.hip[k]}`] : [],
        weight: named ? 6 : 0,
      });
    }
  }
  const cat = getCatalog();
  if (cat) {
    for (let k = 0; k < cat.count; k++) {
      const name = cat.names[k];
      const short = name.includes('/') ? name.split('/')[1].replace(/\s*\(.*\)$/, '') : name.replace(/^\d+\s+/, '');
      idx.add({ kind: 'smallbody', ref: `sb:${k}`, label: name, detail: CLASS_INFO[cat.cls[k]]?.label ?? cat.cls[k], aliases: short !== name ? [short] : [], weight: k < 50 ? 4 : 1 });
    }
  }
  return idx;
}

export function SearchBox() {
  const [version, setVersion] = useState(0);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const a = onCatalog(bump);
    const b = onStars(bump);
    return () => {
      a();
      b();
    };
  }, []);
  const index = useMemo(buildIndex, [version]);
  const results = useMemo(() => index.search(q, 9), [index, q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== input.current && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const choose = (e: SearchEntry) => {
    if (store.get().measure.picking) store.select(e.ref);
    else if (e.kind === 'constellation') {
      store.select(e.ref);
      store.setLayer('constellations', true);
    } else store.flyTo(e.ref);
    setQ('');
    setOpen(false);
    input.current?.blur();
  };

  return (
    <div className="search" role="search">
      <svg viewBox="0 0 24 24" aria-hidden className="search-icon"><path d="M10 4a6 6 0 1 0 3.9 10.6l4.7 4.7 1.4-1.4-4.7-4.7A6 6 0 0 0 10 4Zm0 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" /></svg>
      <input
        ref={input}
        value={q}
        placeholder="Search planets, moons, stars, Latin names…"
        aria-label="Search"
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls="search-results"
        aria-activedescendant={open && results[active] ? `sr-${active}` : undefined}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(results.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && results[active]) choose(results[active]);
          else if (e.key === 'Escape') {
            setQ('');
            input.current?.blur();
          }
          e.stopPropagation();
        }}
      />
      <kbd className="search-kbd">/</kbd>
      {open && results.length > 0 && (
        <ul className="panel search-results" id="search-results" role="listbox">
          {results.map((r, i) => (
            <li key={r.ref} id={`sr-${i}`} role="option" aria-selected={i === active} className={i === active ? 'active' : ''} onMouseDown={() => choose(r)} onMouseEnter={() => setActive(i)}>
              <span className="r-label">{r.label}</span>
              <span className="r-detail">{r.detail}</span>
              <span className="r-kind">{KIND_LABEL[r.kind]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
