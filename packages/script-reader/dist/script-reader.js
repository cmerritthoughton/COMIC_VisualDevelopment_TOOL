// VENDORED from COMIC_FOUNDRY 9447597278c9b0a255de072b1e235257ca2e978e by packages/script-reader/sync.mjs. Do not edit: change Panel Foundry, then re-sync.
var BURST_OUTER = { min: 125, max: 205, usual: 165 };
var BURST_OUTER_BY_LEVEL = { 1: 145, 2: BURST_OUTER.usual, 3: 190 };
var STYLE_WORDS = [
  [/^(?:BURST|RAISED|LOUD|LOUDER|SHOUT|SHOUTS|SHOUTING|SHOUTED|YELL|YELLS|YELLING|SCREAM|SCREAMS|SCREAMING|SCREAMED|ROAR|ROARS|ROARING)$/, "burst"],
  [/^(?:DOUBLE|BOOMING|BOOMS)$/, "double"],
  [/^(?:MENACING|MENACE|COLD)$/, "flatedge"],
  [/^(?:EXCLAIMS|EXCLAIMING|EXCLAIM)$/, "softshout"],
  [/^(?:FLASH|SHOCK|SHOCKED|INNER VOICE)$/, "flash"],
  [/^(?:TREMBLING|TREMBLES|SHAKING|SHAKY|FEAR|AFRAID|SCARED|TERRIFIED)$/, "tremble"],
  [/^(?:RADIO|PHONE|TV|ELECTRIC|INTERCOM|COMMS?|TRANSMISSION)$/, "radio"],
  [/^(?:ELECTRONIC|ELEC|COMPUTER|ROBOT|ROBOTIC|MACHINE|AI|SYNTHETIC)$/, "electronic"],
  [/^(?:WEAK|WEAKLY|WAVY|DISTRESS|DISTRESSED|FAINT|FAINTLY)$/, "wavy"],
  [/^(?:TELEPATHIC|TELEPATHY|TELEPATHICALLY|PSYCHIC)$/, "telepathic"],
  [/^(?:SMALL|MUTTER|MUTTERS|MUTTERING|MUTTERED|ASIDE)$/, "small"],
  [/^(?:SINGING|SINGS|SUNG|SONG|SINGS ALONG)$/, "sung"]
];
function burstLevelOfCue(word) {
  const plain = word.replace(/[()]/g, "").trim().toUpperCase();
  if (/^(?:RAISED|LOUD|LOUDER|SHOUT|SHOUTS)$/.test(plain)) return 1;
  if (/^(?:SCREAM|SCREAMS|SCREAMING|SCREAMED|ROAR|ROARS|ROARING)$/.test(plain)) return 3;
  return 2;
}
function styleOfCue(word) {
  const plain = word.replace(/[()]/g, "").trim().toUpperCase();
  return STYLE_WORDS.find(([pattern]) => pattern.test(plain))?.[1] ?? null;
}
var MAX_PAGES = 400;
var PANEL_NOTE_MAX = 4e3;
var SETTING_MAX = 80;
var SPEAKER_MAX = 60;
var TEXT_MAX = 2e3;
var MONOLOGUE_WORD = /^(?:MONOLOGUE|INTERNAL|INTERNAL MONOLOGUE|INNER|THOUGHTS?)$/i;
var EDITOR_WORD = /^(?:EDITOR|EDITORIAL|EDITOR['’]?S NOTE|ED\.? NOTE)$/i;
var SPOKEN_WORD = /^(?:SPOKEN|VOICE|VOICE[- ]OVER|V\.?O\.?)$/i;
var PLACE_WORD = /^(?:PLACE|LOCATION|LOCALE|SETTING)$/i;
var TIME_WORD = /^(?:TIME|DATE|TIME STAMP|TIMESTAMP)$/i;
var MEDIA_CUE = /^(TEXT|TEXTS|TEXT MESSAGE|SMS|SCREEN|ON SCREEN|NOTE|HANDWRITTEN NOTE|HANDWRITING)(?:\s*\((.*)\))?$/i;
function mediaRole(word) {
  const w = word.toUpperCase();
  return /SCREEN/.test(w) ? "screen" : /NOTE|HANDWRIT/.test(w) ? "note" : "text";
}
var LANGUAGE_WORD = /^IN ([A-Z][A-Z'’ -]{0,30})$/i;
var languageName = (name) => name.trim().replace(/\s+/g, " ").toUpperCase();
var JOINED_WORD = /^(?:JOINED|JOIN|LINKED|CONNECTED)$/i;
function splitJoined(cue) {
  const extension = /\s*\(([^()]*)\)\s*$/.exec(cue);
  if (!extension) return { cue, joined: false };
  const parts = extension[1].split(",").map((part) => part.trim()).filter(Boolean), rest = parts.filter((part) => !JOINED_WORD.test(part));
  if (rest.length === parts.length) return { cue, joined: false };
  const head = cue.slice(0, extension.index);
  return { cue: rest.length ? `${head} (${rest.join(", ")})` : head, joined: true };
}
function captionCue(inside) {
  const parts = inside.split(",").map((part) => part.trim()).filter(Boolean);
  const role = (re) => parts.some((part) => re.test(part));
  const speaker = parts.filter((part) => !MONOLOGUE_WORD.test(part) && !EDITOR_WORD.test(part) && !SPOKEN_WORD.test(part) && !PLACE_WORD.test(part) && !TIME_WORD.test(part)).join(", ");
  const read = { speaker };
  if (role(PLACE_WORD)) read.role = "place";
  else if (role(TIME_WORD)) read.role = "time";
  if (role(EDITOR_WORD)) read.editorial = true;
  else {
    if (role(MONOLOGUE_WORD)) read.monologue = true;
    if (role(SPOKEN_WORD)) read.spoken = true;
  }
  return read;
}
function splitLanguage(cue) {
  const extension = /\s*\(([^()]*)\)\s*$/.exec(cue);
  if (!extension) return { cue };
  const parts = extension[1].split(",").map((part) => part.trim()).filter(Boolean), found = parts.find((part) => LANGUAGE_WORD.test(part));
  if (!found) return { cue };
  const rest = parts.filter((part) => part !== found), head = cue.slice(0, extension.index);
  return { cue: rest.length ? `${head} (${rest.join(", ")})` : head, language: languageName(LANGUAGE_WORD.exec(found)[1]) };
}

var NUMBER_WORDS = Object.fromEntries([
  ..."ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN".split(" ").map((word, i) => [word, i]),
  ..."TWENTY THIRTY FORTY FIFTY SIXTY SEVENTY EIGHTY NINETY".split(" ").map((word, i) => [word, (i + 2) * 10])
]);
function readNumber(text) {
  const digits = /^\d+/.exec(text);
  if (digits) return { value: Number(digits[0]), length: digits[0].length };
  const words = /^([A-Za-z]+)(?:([\s-]+)([A-Za-z]+))?/.exec(text);
  if (!words) return null;
  const first = NUMBER_WORDS[words[1].toUpperCase()], second = words[3] ? NUMBER_WORDS[words[3].toUpperCase()] : void 0;
  if (first === void 0) return null;
  if (first >= 20 && second !== void 0 && second > 0 && second < 10) return { value: first + second, length: words[0].length };
  return { value: first, length: words[1].length };
}
function readHeading(text, word) {
  const match = new RegExp(`^(?:#+\\s*|\\.(?!\\.)\\s*)?${word}S?(?![A-Za-z])\\s*(.*)$`, "i").exec(text.trim());
  if (!match) return null;
  let rest = match[1], n = null, to = null;
  const number = readNumber(rest);
  if (number) {
    n = number.value;
    rest = rest.slice(number.length);
    const range = /^\s*(?:-|–|—|&|and|to|through)\s*/i.exec(rest), end = range ? readNumber(rest.slice(range[0].length)) : null;
    if (range && end) {
      to = end.value;
      rest = rest.slice(range[0].length + end.length);
    }
  }
  rest = rest.trim();
  while (rest.startsWith("(") && rest.includes(")")) rest = rest.slice(rest.indexOf(")") + 1).trim();
  if (!rest) return { n, to, rest: "" };
  if (/^[:.\-—–]/.test(rest)) return { n, to, rest: rest.replace(/^[:.\-—–]+/, "").trim() };
  return null;
}
var placeWords = (text) => text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s\-.])(\p{L})/gu, (_, b, l) => b + l.toUpperCase()) : text;
function settingIn(text) {
  const named = /^(?:LOCATION|SETTING)\s*:\s*(.+)$/i.exec(text.trim());
  if (named) return named[1].trim().slice(0, SETTING_MAX) || null;
  const scene = /^(?:INT\.?\s*\/\s*EXT|I\/E|INT|EXT|EST)(?:\.\s*|\s+)(.+)$/i.exec(text.trim());
  if (!scene) return null;
  const [place, ...when] = scene[1].split(/\s+[-–—]+\s+/).map((part) => part.trim()).filter(Boolean);
  if (!place) return null;
  return [placeWords(place), ...when.map((part) => part === part.toUpperCase() ? part.toLowerCase() : part)].join(", ").slice(0, SETTING_MAX);
}
var CAPTION_CUE = /^(?:CAP|CAPS|CAPTION|CAPTIONS|NARRATION|NARRATIVE|NARRATIVE CAPTION|NARRATIVE BOX|BOX|TITLE CAPTION)(?![A-Z])/;
var SFX_CUE = /^(?:SFX|FX|SOUND|SOUND FX|SOUND EFFECT|SOUND EFFECTS)(?:\s*\d+)?$/;
var NOTE_CUE = /^(?:NOTE|NOTES|ART NOTE|ARTIST NOTE|NOTE TO ARTIST|LETTERER NOTE|NOTE TO LETTERER|EDITOR NOTE|LOCATION|SETTING|TIME|REFERENCE|REF|LAYOUT)$/;
function importCue(typed) {
  const split = splitJoined(typed.replace(/\s*\((?:CONT['’]?D|CONTINUED|CONT\.?)\)\s*/gi, " ").trim()), { cue, language } = splitLanguage(split.cue);
  const read = importCueWithoutLanguage(cue), spoken = language && read.kind !== "caption" && read.kind !== "sfx" ? { ...read, language } : read;
  return split.joined && read.kind !== "sfx" ? { ...spoken, joined: true } : spoken;
}
function importCueWithoutLanguage(cue) {
  const plain = cue.replace(/\s*\((?:CONT['’]?D|CONTINUED|CONT\.?)\)\s*/gi, " ").replace(/\s*\^$/, "").trim();
  const base = plain.replace(/\s*\([^)]*\)\s*$/, "").trim(), upper = base.toUpperCase();
  const extension = (/\(([^)]*)\)\s*$/.exec(plain)?.[1] ?? "").toUpperCase();
  if (CAPTION_CUE.test(upper)) {
    const read = captionCue(/\(([^)]*)\)\s*$/.exec(plain)?.[1] ?? "");
    return { kind: "caption", speaker: read.speaker.slice(0, SPEAKER_MAX), ...read.monologue ? { monologue: true } : {}, ...read.editorial ? { editorial: true } : {}, ...read.spoken ? { spoken: true } : {}, ...read.role ? { role: read.role } : {} };
  }
  const media = MEDIA_CUE.exec(plain);
  if (media) return { kind: "caption", speaker: (media[2] ?? "").trim().slice(0, SPEAKER_MAX), role: mediaRole(media[1]) };
  if (SFX_CUE.test(upper)) return { kind: "sfx", speaker: "" };
  const speaker = (name) => (name.toUpperCase() === "UNNAMED" ? "" : name).slice(0, SPEAKER_MAX);
  if (/THOUGHT|THINK/.test(extension)) return { kind: "thought", speaker: speaker(base) };
  if (/WHISPER/.test(extension)) return { kind: "whisper", speaker: speaker(base) };
  const style = extension ? styleOfCue(extension) : null;
  if (style === "burst" && burstLevelOfCue(extension) !== 2) return { kind: "speech", speaker: speaker(base), style, intensity: burstLevelOfCue(extension) };
  if (style) return { kind: "speech", speaker: speaker(base), style };
  return { kind: "speech", speaker: speaker(plain) };
}
var looksLikeCue = (text) => {
  const outside = text.replace(/\([^)]*\)/g, "").replace(/\^$/, "").trim();
  return outside.length > 0 && text.length <= 80 && /[A-Z]/.test(outside) && !/[a-z]/.test(outside) && !/[:!?]$/.test(outside) && !/^(?:INT|EXT|EST|I\/E)[ .]/.test(outside) && !/^NO COPY\.?$/.test(outside) && (!NOTE_CUE.test(outside) || HANDWRITTEN_NOTE.test(text.trim()));
};
var HANDWRITTEN_NOTE = /^(?:NOTE|HANDWRITTEN NOTE)\s*\([A-Z][A-Z0-9 .'’-]*\)\s*\^?$/;
var LETTERING = /^(?:\d+\s*[.)]?\s+)?([^:]{1,80}?)\s*:(?:\s+(.*))?$/;
function letteringLine(text) {
  const match = LETTERING.exec(text.trim());
  if (!match || !looksLikeCue(match[1]) || /\bTO$/.test(match[1].trim())) return null;
  return { cue: match[1].trim(), words: (match[2] ?? "").trim() };
}
function characterCue(text) {
  const match = /^([^:]{1,80}?)\s*:\s*(.*)$/.exec(text.trim());
  let cue = match ? match[1] : text.trim(), words = match ? match[2] : "";
  const notes = /^((?:\([^)]*\)\s*)+)(.*)$/.exec(words);
  if (notes) {
    cue = `${cue} ${notes[1].trim()}`;
    words = notes[2];
  }
  return { cue: cue.trim(), words: words.trim() };
}
function decodeXml(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (whole, entity) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(Number(lower.slice(1)));
    return { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[lower] ?? whole;
  });
}
function styledText(text, style, paragraphType) {
  if (!/^dialogue$/i.test(paragraphType ?? "") || !text.trim()) return text;
  const mark = /bold/i.test(style) ? "*" : /italic|underline/i.test(style) ? "_" : "";
  if (!mark) return text;
  const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  return `${lead}${mark}${core}${mark}${trail}`;
}
function fountainMarks(text) {
  return text.replace(/\*\*\*(\S(?:.*?\S)?)\*\*\*/g, "$1").replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "$1").replace(/\*(\S(?:.*?\S)?)\*/g, "_$1_").replace(/\u0001/g, "*");
}
function fdxScriptParagraphs(xml) {
  if (!/<FinalDraft\b/.test(xml)) throw new Error("This is not a Final Draft file: it has no FinalDraft element.");
  const body = xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<(TitlePage|HeaderAndFooter|ScriptNotes|ScriptNote)\b[^>]*\/>/g, "").replace(/<(TitlePage|HeaderAndFooter|ScriptNotes|ScriptNote)\b[\s\S]*?<\/\1>/g, "");
  const start = /<Content\b[^>]*>/.exec(body), end = body.lastIndexOf("</Content>");
  if (!start || end < start.index) throw new Error("This Final Draft file has no script content.");
  const content = body.slice(start.index + start[0].length, end);
  const out = [], open = [];
  for (const match of content.matchAll(/<Paragraph\b([^>]*?)(\/?)>|<\/Paragraph>|<Text\b[^>]*\/>|<Text\b([^>]*)>([\s\S]*?)<\/Text>/g)) {
    const [whole, attributes, selfClosing, textAttributes, raw] = match;
    const styleOf = /\bStyle="([^"]*)"/.exec(textAttributes ?? "")?.[1] ?? "";
    const text = raw === void 0 ? void 0 : styledText(decodeXml(raw), styleOf, open[open.length - 1]?.type);
    if (whole.startsWith("<Paragraph")) {
      const paragraph = { type: decodeXml(/\bType="([^"]*)"/.exec(attributes)?.[1] ?? "General"), text: "" };
      if (selfClosing) out.push(paragraph);
      else open.push(paragraph);
    } else if (whole === "</Paragraph>") {
      const paragraph = open.pop();
      if (paragraph && paragraph.type.trim().toLowerCase() === "character") paragraph.text = paragraph.text.replace(/^[^:]*/, (cue) => cue.toUpperCase());
      if (paragraph) out.push(paragraph);
    } else if (text !== void 0 && open.length) open[open.length - 1].text += text;
  }
  return out;
}
function textScriptParagraphs(source) {
  const text = source.replace(/^﻿/, "").replace(/\r\n?/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[\[[\s\S]*?\]\]/g, "");
  const lines = text.split("\n");
  let i = 0;
  if (/^\s*(?:title|credit|author|authors|source|draft date|contact|copyright|notes|revision)\s*:/i.test(lines.find((line) => line.trim()) ?? "")) {
    while (i < lines.length && !lines[i].trim()) i++;
    while (i < lines.length && lines[i].trim()) i++;
  }
  const out = [];
  const isHeading = (line) => !!(readHeading(line, "PAGE") || readHeading(line, "PANEL"));
  const dialogue = () => {
    while (i < lines.length && lines[i].trim() && !isHeading(lines[i].trim()) && !letteringLine(lines[i].trim())) {
      const next = lines[i].trim();
      i++;
      out.push({ type: /^\(.*\)$/.test(next) ? "Parenthetical" : "Dialogue", text: next.replace(/^~\s*/, "") });
    }
  };
  let previousBlank = true;
  while (i < lines.length) {
    let line = lines[i].trim();
    i++;
    if (!line) {
      previousBlank = true;
      continue;
    }
    const afterBlank = previousBlank;
    previousBlank = false;
    if (/^={3,}$/.test(line) || line.startsWith("=") && !line.startsWith("==")) continue;
    if (line.startsWith(">") && !line.endsWith("<")) continue;
    if (/^[A-Z\s.']+TO:$/.test(line)) continue;
    const forcedCharacter = line.startsWith("@");
    line = line.replace(/^#+\s*/, "").replace(/^\.(?!\.)\s*/, "").replace(/^[!@~]\s*/, "").replace(/^>\s*(.*?)\s*<$/, "$1");
    if (!line) continue;
    if (isHeading(line)) {
      out.push({ type: "Action", text: line });
      continue;
    }
    const lettering = letteringLine(line);
    if (lettering) {
      out.push({ type: "Character", text: lettering.cue });
      if (lettering.words) out.push({ type: "Dialogue", text: lettering.words });
      dialogue();
      continue;
    }
    const nextLine = lines[i]?.trim() ?? "";
    if (forcedCharacter || afterBlank && nextLine && looksLikeCue(line) && !isHeading(nextLine)) {
      out.push({ type: "Character", text: line });
      dialogue();
      continue;
    }
    out.push({ type: "Action", text: line });
  }
  return out;
}
var DIALOGUE_TYPES = /* @__PURE__ */ new Set(["dialogue", "lyrics"]);
var SKIPPED_TYPES = /* @__PURE__ */ new Set(["transition", "end of act", "cast list"]);
var CHAPTER_LINE = /^\s*CHAPTER\s+[\w-]+\s*(?::\s*(.*?))?\s*$/i;
function readScriptParagraphs(paragraphs, warnings = []) {
  const pages = [];
  const typeOf = (p) => p.type.trim().toLowerCase();
  const isPageParagraph = (p) => typeOf(p) === "page" || !DIALOGUE_TYPES.has(typeOf(p)) && typeOf(p) !== "character" && !!readHeading(p.text, "PAGE");
  const anyPageHeadings = paragraphs.some(isPageParagraph);
  let page = null, panel = null, line = null;
  let skipping = false, before = 0, lastPage = 0, pendingChapter = null, chapterTitleNext = false;
  const join = (notes, text) => notes ? `${notes}
${text}` : text;
  const startPage = (n) => {
    line = null;
    panel = null;
    lastPage = n;
    if (n < 1 || n > MAX_PAGES) {
      skipping = true;
      page = null;
      warnings.push(`Page ${n} is outside a ${MAX_PAGES}-page book, so its script was not imported.`);
      return;
    }
    skipping = false;
    page = pages.find((item) => item.page === n) ?? null;
    if (!page) {
      page = { page: n, notes: "", panels: [] };
      pages.push(page);
    }
    if (pendingChapter !== null) {
      page.chapter = pendingChapter;
      pendingChapter = null;
    }
  };
  const currentPage = () => {
    if (skipping) return null;
    if (!page && !anyPageHeadings) startPage(1);
    return page;
  };
  const startPanel = (target, id) => {
    line = null;
    panel = target.panels.find((item) => item.panel === id) ?? null;
    if (!panel) {
      panel = { panel: id, notes: "", lines: [] };
      target.panels.push(panel);
    }
  };
  const describe = (text) => {
    const target = currentPage();
    if (!target) {
      if (!skipping) before++;
      return;
    }
    line = null;
    if (target.setting === void 0) {
      const setting = settingIn(text);
      if (setting) target.setting = setting;
    }
    if (/^NO COPY\.?$/i.test(text)) return;
    if (LAYOUT_LINE.test(text)) {
      target.notes = join(target.notes, text);
      return;
    }
    if (panel) panel.notes = join(panel.notes, text);
    else target.notes = join(target.notes, text);
  };
  const letter = (cue, text = "") => {
    const target = currentPage();
    if (!target) {
      if (!skipping) before++;
      return;
    }
    if (!panel) startPanel(target, "1");
    line = { ...cue, text };
    panel.lines.push(line);
  };
  for (const paragraph of paragraphs) {
    const type = typeOf(paragraph), text = paragraph.text.trim();
    if (SKIPPED_TYPES.has(type)) continue;
    if (chapterTitleNext && DIALOGUE_TYPES.has(type)) {
      pendingChapter = text;
      chapterTitleNext = false;
      continue;
    }
    chapterTitleNext = false;
    const chapter = !DIALOGUE_TYPES.has(type) ? CHAPTER_LINE.exec(text) : null;
    if (type === "new act" || chapter) {
      pendingChapter = chapter ? chapter[1] ?? "" : text.replace(/^\s*(?:CHAPTER|ACT)\s+[\w-]+\s*:?\s*/i, "");
      chapterTitleNext = type === "character" && !chapter?.[1];
      continue;
    }
    if (isPageParagraph(paragraph)) {
      const heading = readHeading(text, "PAGE");
      if (!heading && text && typeOf(paragraph) === "page") {
        warnings.push(`A Page element that is not a page heading ("${text.slice(0, 40)}\u2026") and what follows it were not imported.`);
        skipping = true;
        page = null;
        panel = null;
        line = null;
        continue;
      }
      if (heading?.n != null && heading.n < lastPage) {
        warnings.push(`Page ${heading.n} comes after page ${lastPage}; it and what follows were not imported, as template examples are not.`);
        skipping = true;
        page = null;
        panel = null;
        line = null;
        continue;
      }
      const n = heading?.n ?? lastPage + 1;
      if (heading?.to && heading.to > n) warnings.push(`Pages ${n}\u2013${heading.to} are written as a spread; their script was imported to page ${n}.`);
      startPage(n);
      if (heading?.to && heading.to > n) lastPage = Math.max(lastPage, heading.to);
      if (heading?.rest) describe(heading.rest);
      else if (!heading && text) describe(text);
      continue;
    }
    if (DIALOGUE_TYPES.has(type)) {
      if (!text) continue;
      if (line) line.text = line.text ? `${line.text} ${text}` : text;
      else describe(text);
      continue;
    }
    if (type === "character") {
      if (!text) continue;
      const misplaced = readHeading(text, "PANEL");
      if (misplaced) {
        const target = currentPage();
        if (!target) {
          if (!skipping) before++;
          continue;
        }
        const previous = target.panels.length ? Number(target.panels[target.panels.length - 1].panel) || target.panels.length : 0;
        warnings.push(`"${text}" on page ${target.page} was typed as a character cue; it was read as a panel heading.`);
        startPanel(target, String(misplaced.n ?? previous + 1));
        if (misplaced.rest) describe(misplaced.rest);
        continue;
      }
      const cue = characterCue(text);
      letter(importCue(cue.cue), cue.words);
      continue;
    }
    if (type === "parenthetical") {
      if (line && line.kind === "speech" && line.speaker) {
        if (/THOUGHT|THINK/i.test(text)) line.kind = "thought";
        else if (/WHISPER/i.test(text)) line.kind = "whisper";
        else {
          const style = styleOfCue(text);
          if (style) {
            line.style = style;
            if (style === "burst" && burstLevelOfCue(text) !== 2) line.intensity = burstLevelOfCue(text);
          }
        }
      }
      continue;
    }
    if (type === "sound effects" || type === "sound effect" || type === "sfx") {
      if (text) letter({ kind: "sfx", speaker: "" }, text.replace(/^(?:SFX|FX)\s*:\s*/i, ""));
      continue;
    }
    if (type === "caption") {
      if (text) letter({ kind: "caption", speaker: "" }, text.replace(/^(?:CAPTION|CAP)\s*:\s*/i, ""));
      continue;
    }
    const panelHeading = readHeading(text, "PANEL");
    if (type === "panel" || panelHeading) {
      const target = currentPage();
      if (!target) {
        if (!skipping) before++;
        continue;
      }
      const previous = target.panels.length ? Number(target.panels[target.panels.length - 1].panel) || target.panels.length : 0;
      startPanel(target, String(panelHeading?.n ?? previous + 1));
      if (panelHeading?.rest) describe(panelHeading.rest);
      else if (!panelHeading && text) describe(text);
      continue;
    }
    if (!text) continue;
    const lettering = letteringLine(text);
    if (lettering) {
      letter(importCue(lettering.cue), lettering.words);
      continue;
    }
    describe(text);
  }
  const shortened = [];
  for (const item of pages) for (const p of item.panels) {
    if (p.notes.length > PANEL_NOTE_MAX) {
      p.notes = p.notes.slice(0, PANEL_NOTE_MAX);
      shortened.push(`page ${item.page}, panel ${p.panel}`);
    }
    for (const l of p.lines) if (l.text.length > TEXT_MAX) {
      l.text = l.text.slice(0, TEXT_MAX);
      shortened.push(`page ${item.page}, panel ${p.panel}`);
    }
  }
  if (shortened.length) warnings.push(`Text longer than the app holds was shortened on ${[...new Set(shortened)].join("; ")}.`);
  if (before) warnings.push("Text before the first page heading, such as a title page, was not imported.");
  return pages.sort((a, b) => a.page - b.page);
}
function readScriptFile(name, content) {
  const warnings = [];
  const fdx = /\.fdx$/i.test(name) || /^\s*(?:<\?xml[^>]*>\s*)?<FinalDraft\b/.test(content);
  const format = fdx ? "Final Draft" : /\.(?:fountain|spmd)$/i.test(name) ? "Fountain" : "plain text";
  const paragraphs = (fdx ? fdxScriptParagraphs(content) : textScriptParagraphs(content)).map((p) => format === "Fountain" && p.type === "Dialogue" ? { ...p, text: fountainMarks(p.text) } : p);
  const pages = readScriptParagraphs(paragraphs, warnings);
  const headed = paragraphs.some((p) => p.type.trim().toLowerCase() === "page" || readHeading(p.text, "PAGE"));
  if (!pages.some((page) => page.panels.length || headed && page.notes)) throw new Error("No script was found. Pages start with a heading such as PAGE ONE or PAGE 1, and panels with PANEL 1.");
  return { format, pages, warnings };
}
var LAYOUT_LINE = /^\s*LAYOUT\s*:\s*(.+?)\s*$/im;
export {
  LAYOUT_LINE,
  characterCue,
  fdxScriptParagraphs,
  fountainMarks,
  importCue,
  readHeading,
  readScriptFile,
  readScriptParagraphs,
  settingIn,
  textScriptParagraphs
};
