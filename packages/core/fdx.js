// FDX comic-script parser. Pure JS; takes an XML Document (browser DOMParser or @xmldom/xmldom).
// Spec: spec/FDX.md. Read-only. Never throws on unknown structure; reports warnings.

export const SCHEMA_VERSION = '0.1';

const NUM_WORDS = { one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,
  eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15 };

const kids = (el, name) => Array.from(el.childNodes || []).filter(n => n.nodeType === 1 && (!name || n.nodeName === name));
const textOf = p => kids(p, 'Text').map(t => t.textContent || '').join('');
const clean = s => s.replace(/\s+/g, ' ').trim();

/** "PAGE 2-3", "PAGE 1:  Two Panels", "Page 7: Intro…" → {start, end, note} or null */
export function parsePageHeading(s) {
  const m = clean(s).match(/^page\s+(\d+)(?:\s*[-–]\s*(\d+))?\s*:?\s*(.*)$/i);
  if (!m) return null;
  return { start: +m[1], end: m[2] ? +m[2] : +m[1], note: m[3] || '' };
}

/** "PANEL 1:", "Panel one (up to 9…):", "Panel Three:", "PANEL 1: IN THE JUNGLE…" → {number, note} or null */
export function parsePanelHeading(s) {
  const m = clean(s).match(/^panel\s+(\d+|[a-z]+)\b\s*(?:\([^)]*\))?\s*:?\s*(.*)$/i);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? +m[1] : NUM_WORDS[m[1].toLowerCase()];
  return n ? { number: n, note: m[2] || '' } : null;
}

/** Character cue → speaker, kind, balloon modifiers, inline text.
 *  "DETROIT:", "Merrick:", "CAPTION 1: 15 hours ago…", "SFX 1: Thunk (…)", "OuR HERO: (OP)", "CHARACTER 3: (off panel)" */
export function parseCue(s) {
  const raw = clean(s);
  let [, name = raw, rest = ''] = raw.match(/^([^:]*):\s*(.*)$/) || [];
  name = clean(name);
  const mods = [];
  name = name.replace(/\(([^)]*)\)/g, (_, x) => (mods.push(x.trim().toUpperCase()), '')).trim();
  rest = rest.replace(/^\(([^)]*)\)\s*/, (_, x) => (mods.push(x.trim().toUpperCase()), ''));
  const upper = name.toUpperCase();
  let kind = 'dialogue', index = null;
  let m;
  if ((m = upper.match(/^(CAPTION|CAP)\b\s*(\d+)?/))) { kind = 'caption'; index = m[2] ? +m[2] : null; }
  else if ((m = upper.match(/^SFX\b\s*(\d+)?/))) { kind = 'sfx'; index = m[1] ? +m[1] : null; }
  if (mods.some(x => /THOUGHT|THOT/.test(x))) kind = kind === 'dialogue' ? 'thought' : kind;
  return { speaker: kind === 'dialogue' || kind === 'thought' ? upper : null, kind, index, modifiers: mods, inlineText: rest };
}

export const panelId = (issue, page, panel) =>
  `ISS-${String(issue).padStart(3, '0')}-P${String(page).padStart(2, '0')}-${String(panel).padStart(2, '0')}`;

/**
 * parseFdx(doc, {issue}) → { meta, pages:[{number,end,note,panels:[{id,number,note,description,balloons:[]}]}], characters, tagCategories, warnings }
 */
export function parseFdx(doc, { issue = 1 } = {}) {
  const root = doc.documentElement;
  const warnings = [];
  if (!root || root.nodeName !== 'FinalDraft') return { error: 'Not a Final Draft document' };

  const content = kids(root, 'Content')[0];
  const declaredTypes = kids(root, 'ElementSettings').map(e => e.getAttribute('Type'));
  const hasComicTypes = declaredTypes.includes('Page') && declaredTypes.includes('Panel');
  if (!hasComicTypes) warnings.push({ code: 'NOT_COMIC_TEMPLATE', msg: 'No Page/Panel element types declared; not a graphic novel template.' });

  const pages = [];
  let page = null, panel = null, cue = null, skipping = false;
  const usedTypes = {};

  const ensurePanel = (why) => {
    if (!page) { page = { number: 0, end: 0, note: '', notes: [], panels: [], implicit: true }; pages.push(page); warnings.push({ code: 'CONTENT_BEFORE_PAGE', msg: why }); }
    if (!panel) { panel = { number: page.panels.length + 1, note: '', description: [], balloons: [], implicit: true }; page.panels.push(panel); warnings.push({ code: 'CONTENT_BEFORE_PANEL', page: page.number, msg: why }); }
  };

  kids(content, 'Paragraph').forEach((p, i) => {
    const type = p.getAttribute('Type') || 'General';
    usedTypes[type] = (usedTypes[type] || 0) + 1;
    const txt = clean(textOf(p));
    if (!txt && type !== 'Page' && type !== 'Panel') return;
    if (skipping && type !== 'Page') return;

    switch (type) {
      case 'Page': {
        const h = parsePageHeading(txt);
        if (!h) { warnings.push({ code: 'UNPARSED_PAGE_SKIPPED_UNTIL_NEXT_PAGE', para: i, text: txt.slice(0, 80) }); skipping = true; panel = null; return; }
        const last = pages[pages.length - 1];
        if (last && h.start <= last.end) {
          warnings.push({ code: 'PAGE_OUT_OF_SEQUENCE_SKIPPED', page: h.start, after: last.end }); skipping = true; panel = null; return;
        }
        skipping = false;
        page = { number: h.start, end: h.end, note: h.note, notes: [], panels: [] };
        if (h.end > h.start) page.spread = true;
        pages.push(page); panel = null; cue = null; return;
      }
      case 'Panel': {
        if (!page) ensurePanel('Panel before any Page');
        const h = parsePanelHeading(txt);
        const number = h ? h.number : page.panels.length + 1;
        if (!h) warnings.push({ code: 'UNPARSED_PANEL', page: page.number, text: txt.slice(0, 80) });
        else if (h.number !== page.panels.length + 1) warnings.push({ code: 'PANEL_NUMBER_GAP', page: page.number, expected: page.panels.length + 1, got: h.number });
        panel = { number, note: h ? h.note : txt, description: [], balloons: [] };
        if (panel.note) panel.description.push(panel.note);
        page.panels.push(panel); cue = null; return;
      }
      case 'Action': case 'General': case 'Shot':
        if (page && !panel) { page.notes.push(txt); return; }   // page-level notes before first panel
        ensurePanel('Action before Panel'); panel.description.push(txt); cue = null; return;
      case 'Character': {
        if (/^panel\b/i.test(txt) && parsePanelHeading(txt)) {
          warnings.push({ code: 'PANEL_TYPED_AS_CHARACTER', page: page && page.number, text: txt });
          const h = parsePanelHeading(txt);
          panel = { number: h.number, note: h.note, description: h.note ? [h.note] : [], balloons: [] };
          page.panels.push(panel); cue = null; return;
        }
        ensurePanel('Character cue before Panel');
        cue = parseCue(txt);
        const b = { ...cue, text: cue.inlineText, parenthetical: [] };
        delete b.inlineText;
        panel.balloons.push(b); return;
      }
      case 'Parenthetical': {
        ensurePanel('Parenthetical before Panel');
        const last = panel.balloons[panel.balloons.length - 1];
        if (!last) { warnings.push({ code: 'ORPHAN_PARENTHETICAL', page: page.number, text: txt }); return; }
        if (!/^\(.*\)$/.test(txt)) warnings.push({ code: 'DIALOGUE_IN_PARENTHETICAL', page: page.number, panel: panel.number, text: txt.slice(0, 60) });
        last.parenthetical.push(txt.replace(/^\(|\)$/g, '')); return;
      }
      case 'Dialogue': {
        ensurePanel('Dialogue before Panel');
        const last = panel.balloons[panel.balloons.length - 1];
        if (!last || !cue) { warnings.push({ code: 'DIALOGUE_WITHOUT_CUE', page: page.number, panel: panel.number, text: txt.slice(0, 60) }); return; }
        last.text = last.text ? `${last.text} ${txt}` : txt; return;
      }
      case 'SFX': {
        ensurePanel('SFX before Panel');
        panel.balloons.push({ speaker: null, kind: 'sfx', index: null, modifiers: [], text: txt, parenthetical: [] }); return;
      }
      default:
        warnings.push({ code: 'UNKNOWN_TYPE', type, text: txt.slice(0, 60) });
    }
  });

  // IDs, word counts, empty-balloon cleanup
  const characters = {};
  for (const pg of pages) pg.notes = (pg.notes || []).join('\n');
  for (const pg of pages) for (const pn of pg.panels) {
    pn.id = panelId(issue, pg.number, pn.number);
    pn.description = pn.description.join('\n');
    pn.balloons = pn.balloons.filter(b => b.text || b.parenthetical.length);
    pn.wordCount = pn.balloons.reduce((n, b) => n + (b.text ? b.text.split(/\s+/).length : 0), 0);
    if (pn.wordCount > 35) warnings.push({ code: 'WORDS_OVER_35', panel: pn.id, words: pn.wordCount });
    for (const b of pn.balloons) if (b.speaker) (characters[b.speaker] ||= { name: b.speaker, panels: new Set() }).panels.add(pn.id);
  }

  const tagCategories = Array.from(root.getElementsByTagName('TagCategory')).map(c => ({
    id: c.getAttribute('Id'), name: c.getAttribute('Name'), number: +c.getAttribute('Number') }));

  return {
    schemaVersion: SCHEMA_VERSION,
    meta: { documentType: root.getAttribute('DocumentType'), fdxVersion: root.getAttribute('Version'), declaredTypes, usedTypes },
    pages,
    characters: Object.values(characters).map(c => ({ name: c.name, panelCount: c.panels.size, firstPanel: [...c.panels][0] })),
    tagCategories,
    warnings,
  };
}
