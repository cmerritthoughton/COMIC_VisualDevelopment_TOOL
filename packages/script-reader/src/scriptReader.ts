// The script reader: a Final Draft file, a Fountain file, or a plain-text comic script, read into
// pages, panels, descriptions, and lettering. It depends only on script.ts, so it can be copied whole
// into other tools (the Comic Visual Development Tool vendors it; see that repo's ADR-003). Merging an
// imported script into a book stays in scriptImport.ts.
//
// Every format is first read as a list of paragraphs (Final Draft's own element types, or the same
// types worked out from plain text), and one reader turns those into pages and panels. A paragraph
// reading PAGE ONE, PAGE 1, or PAGES 2-3 starts a page; PANEL 1 or Panel One starts a panel; a
// character cue and its dialogue make a lettering line; anything else is a description.
import { MAX_PAGES, MEDIA_CUE, PANEL_NOTE_MAX, SETTING_MAX, SPEAKER_MAX, TEXT_MAX, burstLevelOfCue, captionCue, mediaRole, splitJoined, splitLanguage, styleOfCue, type CueRead } from "./script.ts";


export type ImportedLine = CueRead & { text: string };
export type ImportedPanel = { panel: string; notes: string; lines: ImportedLine[] };
/** A page of an imported script. `chapter` is set when a chapter heading comes before it: its title, or "" for none. */
export type ImportedPage = { page: number; notes: string; panels: ImportedPanel[]; chapter?: string; /** The first LOCATION:, SETTING: or scene heading on the page (J5). */ setting?: string };
export type ImportedScript = { format: "Final Draft" | "Fountain" | "plain text"; pages: ImportedPage[]; warnings: string[] };
/** A paragraph of a script file: Final Draft's element type, or the one worked out from plain text, and its text. */
export type ScriptParagraph = { type: string; text: string };

// ---- Numbers and headings ----

const NUMBER_WORDS: Record<string, number> = Object.fromEntries([
  ..."ZERO ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE TEN ELEVEN TWELVE THIRTEEN FOURTEEN FIFTEEN SIXTEEN SEVENTEEN EIGHTEEN NINETEEN".split(" ").map((word, i) => [word, i] as const),
  ..."TWENTY THIRTY FORTY FIFTY SIXTY SEVENTY EIGHTY NINETY".split(" ").map((word, i) => [word, (i + 2) * 10] as const),
]);

/** A number at the start of the text, in digits or words (TWENTY-TWO), and how many characters it takes. */
function readNumber(text: string): { value: number; length: number } | null {
  const digits = /^\d+/.exec(text);
  if (digits) return { value: Number(digits[0]), length: digits[0].length };
  const words = /^([A-Za-z]+)(?:([\s-]+)([A-Za-z]+))?/.exec(text);
  if (!words) return null;
  const first = NUMBER_WORDS[words[1].toUpperCase()], second = words[3] ? NUMBER_WORDS[words[3].toUpperCase()] : undefined;
  if (first === undefined) return null;
  if (first >= 20 && second !== undefined && second > 0 && second < 10) return { value: first + second, length: words[0].length };
  return { value: first, length: words[1].length };
}

/**
 * Reads a page or panel heading: PAGE ONE, Page 1, PAGES 2-3, PAGE SIX (LEFT, 6 PANELS),
 * PANEL 2 (NOT IN THIS LAYOUT), or Panel 3: a description. Returns its number (null when it has
 * none, as Final Draft's own Page and Panel elements may not), a range's end, and the text after
 * it. Returns null when the paragraph is not a heading, such as "Page one of the letter burns".
 */
export function readHeading(text: string, word: "PAGE" | "PANEL"): { n: number | null; to: number | null; rest: string } | null {
  const match = new RegExp(`^(?:#+\\s*|\\.(?!\\.)\\s*)?${word}S?(?![A-Za-z])\\s*(.*)$`, "i").exec(text.trim());
  if (!match) return null;
  let rest = match[1], n: number | null = null, to: number | null = null;
  const number = readNumber(rest);
  if (number) {
    n = number.value;
    rest = rest.slice(number.length);
    const range = /^\s*(?:-|–|—|&|and|to|through)\s*/i.exec(rest), end = range ? readNumber(rest.slice(range[0].length)) : null;
    if (range && end) { to = end.value; rest = rest.slice(range[0].length + end.length); }
  }
  rest = rest.trim();
  while (rest.startsWith("(") && rest.includes(")")) rest = rest.slice(rest.indexOf(")") + 1).trim();
  if (!rest) return { n, to, rest: "" };
  if (/^[:.\-—–]/.test(rest)) return { n, to, rest: rest.replace(/^[:.\-—–]+/, "").trim() };
  return null;
}

// ---- Settings (J5) ----

// A place in capitals as it would be written: HARBOUR as Harbour, and the time after it in lower case.
const placeWords = (text: string) => (text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s\-.])(\p{L})/gu, (_, b: string, l: string) => b + l.toUpperCase()) : text);
/**
 * The setting a description names, or null: LOCATION: or SETTING: and what follows, or a scene heading such as
 * INT. HARBOUR – NIGHT, read as "Harbour, night".
 */
export function settingIn(text: string): string | null {
  const named = /^(?:LOCATION|SETTING)\s*:\s*(.+)$/i.exec(text.trim());
  if (named) return named[1].trim().slice(0, SETTING_MAX) || null;
  const scene = /^(?:INT\.?\s*\/\s*EXT|I\/E|INT|EXT|EST)(?:\.\s*|\s+)(.+)$/i.exec(text.trim());
  if (!scene) return null;
  const [place, ...when] = scene[1].split(/\s+[-–—]+\s+/).map(part => part.trim()).filter(Boolean);
  if (!place) return null;
  return [placeWords(place), ...when.map(part => (part === part.toUpperCase() ? part.toLowerCase() : part))].join(", ").slice(0, SETTING_MAX);
}

// ---- Character cues ----

const CAPTION_CUE = /^(?:CAP|CAPS|CAPTION|CAPTIONS|NARRATION|NARRATIVE|NARRATIVE CAPTION|NARRATIVE BOX|BOX|TITLE CAPTION)(?![A-Z])/;
// A sound effect, numbered or not: SFX, SFX 1, FX 2 (numbers as Final Draft comic scripts write them).
const SFX_CUE = /^(?:SFX|FX|SOUND|SOUND FX|SOUND EFFECT|SOUND EFFECTS)(?:\s*\d+)?$/;
// Words in capitals before a colon that head a note, not a line of lettering.
const NOTE_CUE = /^(?:NOTE|NOTES|ART NOTE|ARTIST NOTE|NOTE TO ARTIST|LETTERER NOTE|NOTE TO LETTERER|EDITOR NOTE|LOCATION|SETTING|TIME|REFERENCE|REF|LAYOUT)$/;

/**
 * A character cue as scripts write it, as a line's kind and speaker. Takes the cues this app writes
 * (MARA, JOE (THOUGHT), CAPTION, SFX, UNNAMED) and common variations: CAP, CAPTION (MARA),
 * NARRATION, FX, SOUND, NAME (WHISPERING), NAME (THOUGHTS), and drops (CONT'D). Other notes in
 * parentheses, such as (OFF) or (SMALL), stay with the name as instructions for the letterer.
 */
export function importCue(typed: string): CueRead {
  // IN SPANISH among the parentheses names the line's language (E22); the rest reads as before.
  // JOINED among them joins the balloon to the one before it (E36).
  const split = splitJoined(typed.replace(/\s*\((?:CONT['’]?D|CONTINUED|CONT\.?)\)\s*/gi, " ").trim()), { cue, language } = splitLanguage(split.cue);
  const read = importCueWithoutLanguage(cue), spoken = language && read.kind !== "caption" && read.kind !== "sfx" ? { ...read, language } : read;
  return split.joined && read.kind !== "sfx" ? { ...spoken, joined: true } : spoken;
}
function importCueWithoutLanguage(cue: string): CueRead {
  const plain = cue.replace(/\s*\((?:CONT['’]?D|CONTINUED|CONT\.?)\)\s*/gi, " ").replace(/\s*\^$/, "").trim();
  const base = plain.replace(/\s*\([^)]*\)\s*$/, "").trim(), upper = base.toUpperCase();
  const extension = (/\(([^)]*)\)\s*$/.exec(plain)?.[1] ?? "").toUpperCase();
  // A caption's parentheses name its narrator (E7) and mark internal monologue: CAPTION (MARA, MONOLOGUE).
  if (CAPTION_CUE.test(upper)) { const read = captionCue(/\(([^)]*)\)\s*$/.exec(plain)?.[1] ?? ""); return { kind: "caption", speaker: read.speaker.slice(0, SPEAKER_MAX), ...(read.monologue ? { monologue: true } : {}), ...(read.editorial ? { editorial: true } : {}), ...(read.spoken ? { spoken: true } : {}), ...(read.role ? { role: read.role } : {}) }; }
  // E26: TEXT (MARA), SCREEN, NOTE (MARA).
  const media = MEDIA_CUE.exec(plain);
  if (media) return { kind: "caption", speaker: (media[2] ?? "").trim().slice(0, SPEAKER_MAX), role: mediaRole(media[1]) };
  if (SFX_CUE.test(upper)) return { kind: "sfx", speaker: "" };
  const speaker = (name: string) => (name.toUpperCase() === "UNNAMED" ? "" : name).slice(0, SPEAKER_MAX);
  if (/THOUGHT|THINK/.test(extension)) return { kind: "thought", speaker: speaker(base) };
  if (/WHISPER/.test(extension)) return { kind: "whisper", speaker: speaker(base) };
  const style = extension ? styleOfCue(extension) : null;
  if (style === "burst" && burstLevelOfCue(extension) !== 2) return { kind: "speech", speaker: speaker(base), style, intensity: burstLevelOfCue(extension) };
  if (style) return { kind: "speech", speaker: speaker(base), style };
  return { kind: "speech", speaker: speaker(plain) };
}

// Text in capitals, ignoring anything in parentheses: how a cue looks.
const looksLikeCue = (text: string) => {
  const outside = text.replace(/\([^)]*\)/g, "").replace(/\^$/, "").trim();
  return outside.length > 0 && text.length <= 80 && /[A-Z]/.test(outside) && !/[a-z]/.test(outside) && !/[:!?]$/.test(outside)
    && !/^(?:INT|EXT|EST|I\/E)[ .]/.test(outside) && !/^NO COPY\.?$/.test(outside) && (!NOTE_CUE.test(outside) || HANDWRITTEN_NOTE.test(text.trim()));
};
// E26: NOTE (MARA), a handwritten note with its writer named, is lettering; a bare NOTE stays a note to the artist.
const HANDWRITTEN_NOTE = /^(?:NOTE|HANDWRITTEN NOTE)\s*\([A-Z][A-Z0-9 .'’-]*\)\s*\^?$/;

// A line of lettering written on one line, as full scripts do: "3. MARA: Words", "MARA: Words".
const LETTERING = /^(?:\d+\s*[.)]?\s+)?([^:]{1,80}?)\s*:(?:\s+(.*))?$/;
function letteringLine(text: string): { cue: string; words: string } | null {
  const match = LETTERING.exec(text.trim());
  if (!match || !looksLikeCue(match[1]) || /\bTO$/.test(match[1].trim())) return null;
  return { cue: match[1].trim(), words: (match[2] ?? "").trim() };
}

/**
 * A Character paragraph as Final Draft comic writers type it: the cue in any case, often ending in a
 * colon, sometimes with the words or a note after it (MeRRICK:, CAPTION 1: 15 hours ago, SFX 1: THUNK,
 * CHARACTER 3: (off panel)). Notes in parentheses straight after the colon stay with the cue, and the rest
 * are the words. (A Final Draft file's cues are read in capitals, as Final Draft shows them.)
 */
export function characterCue(text: string): { cue: string; words: string } {
  const match = /^([^:]{1,80}?)\s*:\s*(.*)$/.exec(text.trim());
  let cue = match ? match[1] : text.trim(), words = match ? match[2] : "";
  const notes = /^((?:\([^)]*\)\s*)+)(.*)$/.exec(words);
  if (notes) { cue = `${cue} ${notes[1].trim()}`; words = notes[2]; }
  return { cue: cue.trim(), words: words.trim() };
}

// ---- Reading files as paragraphs ----

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (whole, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) return String.fromCodePoint(parseInt(lower.slice(2), 16));
    if (lower.startsWith("#")) return String.fromCodePoint(Number(lower.slice(1)));
    return ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[lower] ?? whole;
  });
}

// A Final Draft text run in a dialogue paragraph as the script's marks: *bold* for emphasis, _italic_
// for italics or underline (a screenplay's italics). Spaces stay outside the marks.
function styledText(text: string, style: string, paragraphType: string | undefined): string {
  if (!/^dialogue$/i.test(paragraphType ?? "") || !text.trim()) return text;
  const mark = /bold/i.test(style) ? "*" : /italic|underline/i.test(style) ? "_" : "";
  if (!mark) return text;
  const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  return `${lead}${mark}${core}${mark}${trail}`;
}

/** Fountain's emphasis as the script's marks: ***bold italic*** and **bold** become *emphasis*, *italic* and _underline_ become _italics_. */
export function fountainMarks(text: string): string {
  return text.replace(/\*\*\*(\S(?:.*?\S)?)\*\*\*/g, "\u0001$1\u0001").replace(/\*\*(\S(?:.*?\S)?)\*\*/g, "\u0001$1\u0001")
    .replace(/\*(\S(?:.*?\S)?)\*/g, "_$1_").replace(/\u0001/g, "*");
}

/** The paragraphs of a Final Draft file's script, in order, leaving out its title page, header, and notes. */
export function fdxScriptParagraphs(xml: string): ScriptParagraph[] {
  if (!/<FinalDraft\b/.test(xml)) throw new Error("This is not a Final Draft file: it has no FinalDraft element.");
  const body = xml.replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(TitlePage|HeaderAndFooter|ScriptNotes|ScriptNote)\b[^>]*\/>/g, "")
    .replace(/<(TitlePage|HeaderAndFooter|ScriptNotes|ScriptNote)\b[\s\S]*?<\/\1>/g, "");
  const start = /<Content\b[^>]*>/.exec(body), end = body.lastIndexOf("</Content>");
  if (!start || end < start.index) throw new Error("This Final Draft file has no script content.");
  const content = body.slice(start.index + start[0].length, end);
  const out: ScriptParagraph[] = [], open: ScriptParagraph[] = [];
  for (const match of content.matchAll(/<Paragraph\b([^>]*?)(\/?)>|<\/Paragraph>|<Text\b[^>]*\/>|<Text\b([^>]*)>([\s\S]*?)<\/Text>/g)) {
    const [whole, attributes, selfClosing, textAttributes, raw] = match;
    // Styled dialogue comes back as the script's marks: bold for emphasis, italic or underline for italics.
    const styleOf = /\bStyle="([^"]*)"/.exec(textAttributes ?? "")?.[1] ?? "";
    const text = raw === undefined ? undefined : styledText(decodeXml(raw), styleOf, open[open.length - 1]?.type);
    if (whole.startsWith("<Paragraph")) {
      const paragraph = { type: decodeXml(/\bType="([^"]*)"/.exec(attributes)?.[1] ?? "General"), text: "" };
      if (selfClosing) out.push(paragraph); else open.push(paragraph);
    } else if (whole === "</Paragraph>") {
      const paragraph = open.pop();
      // Final Draft shows the Character element in capitals, whatever case was typed (MeRRICK:), so its
      // cue is read in capitals; words typed after the cue's colon keep their case.
      if (paragraph && paragraph.type.trim().toLowerCase() === "character") paragraph.text = paragraph.text.replace(/^[^:]*/, cue => cue.toUpperCase());
      if (paragraph) out.push(paragraph);
    } else if (text !== undefined && open.length) open[open.length - 1].text += text;
  }
  return out;
}

/**
 * The paragraphs of a plain-text or Fountain script. Headings, descriptions, and lettering written
 * on one line ("1. MARA: Words") are read as full scripts write them; a cue in capitals on a line of
 * its own, after a blank line and before its dialogue, is read as screenplays and Fountain write it.
 * Fountain's title page, notes, boneyard, synopses, section marks, and forced-element marks are understood.
 */
export function textScriptParagraphs(source: string): ScriptParagraph[] {
  const text = source.replace(/^﻿/, "").replace(/\r\n?/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\[\[[\s\S]*?\]\]/g, "");
  const lines = text.split("\n");
  let i = 0;
  // A Fountain title page: "Key: value" lines up to the first blank line.
  if (/^\s*(?:title|credit|author|authors|source|draft date|contact|copyright|notes|revision)\s*:/i.test(lines.find(line => line.trim()) ?? "")) {
    while (i < lines.length && !lines[i].trim()) i++;
    while (i < lines.length && lines[i].trim()) i++;
  }
  const out: ScriptParagraph[] = [];
  const isHeading = (line: string) => !!(readHeading(line, "PAGE") || readHeading(line, "PANEL"));
  // Lines straight after a cue are its dialogue, up to a blank line, a heading, or the next cue.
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
    if (!line) { previousBlank = true; continue; }
    const afterBlank = previousBlank;
    previousBlank = false;
    // Fountain marks: page breaks, synopses, and transitions are left out; the others are stripped.
    if (/^={3,}$/.test(line) || (line.startsWith("=") && !line.startsWith("=="))) continue;
    if (line.startsWith(">") && !line.endsWith("<")) continue;
    if (/^[A-Z\s.']+TO:$/.test(line)) continue;
    const forcedCharacter = line.startsWith("@");
    line = line.replace(/^#+\s*/, "").replace(/^\.(?!\.)\s*/, "").replace(/^[!@~]\s*/, "").replace(/^>\s*(.*?)\s*<$/, "$1");
    if (!line) continue;
    if (isHeading(line)) { out.push({ type: "Action", text: line }); continue; }
    const lettering = letteringLine(line);
    if (lettering) {
      out.push({ type: "Character", text: lettering.cue });
      if (lettering.words) out.push({ type: "Dialogue", text: lettering.words });
      dialogue();
      continue;
    }
    const nextLine = lines[i]?.trim() ?? "";
    if (forcedCharacter || (afterBlank && nextLine && looksLikeCue(line) && !isHeading(nextLine))) {
      out.push({ type: "Character", text: line });
      dialogue();
      continue;
    }
    out.push({ type: "Action", text: line });
  }
  return out;
}

// ---- Paragraphs to pages ----

const DIALOGUE_TYPES = new Set(["dialogue", "lyrics"]);
const SKIPPED_TYPES = new Set(["transition", "end of act", "cast list"]);
// A chapter heading, as the exports write it and writers type it: CHAPTER TWO, CHAPTER 2: The Harbour.
const CHAPTER_LINE = /^\s*CHAPTER\s+[\w-]+\s*(?::\s*(.*?))?\s*$/i;

/** Turns a script's paragraphs into pages, panels, descriptions, and lettering. */
export function readScriptParagraphs(paragraphs: ScriptParagraph[], warnings: string[] = []): ImportedPage[] {
  const pages: ImportedPage[] = [];
  const typeOf = (p: ScriptParagraph) => p.type.trim().toLowerCase();
  const isPageParagraph = (p: ScriptParagraph) => typeOf(p) === "page" || (!DIALOGUE_TYPES.has(typeOf(p)) && typeOf(p) !== "character" && !!readHeading(p.text, "PAGE"));
  const anyPageHeadings = paragraphs.some(isPageParagraph);
  // Set inside the helpers below, so typed by assertion to keep TypeScript from narrowing them to null.
  let page = null as ImportedPage | null, panel = null as ImportedPanel | null, line = null as ImportedLine | null;
  let skipping = false, before = 0, lastPage = 0, pendingChapter: string | null = null, chapterTitleNext = false;
  const join = (notes: string, text: string) => (notes ? `${notes}\n${text}` : text);

  const startPage = (n: number) => {
    line = null; panel = null; lastPage = n;
    if (n < 1 || n > MAX_PAGES) { skipping = true; page = null; warnings.push(`Page ${n} is outside a ${MAX_PAGES}-page book, so its script was not imported.`); return; }
    skipping = false;
    page = pages.find(item => item.page === n) ?? null;
    if (!page) { page = { page: n, notes: "", panels: [] }; pages.push(page); }
    if (pendingChapter !== null) { page.chapter = pendingChapter; pendingChapter = null; }
  };
  // The page being read. With no page headings anywhere, everything is page 1.
  const currentPage = (): ImportedPage | null => {
    if (skipping) return null;
    if (!page && !anyPageHeadings) startPage(1);
    return page;
  };
  const startPanel = (target: ImportedPage, id: string) => {
    line = null;
    panel = target.panels.find(item => item.panel === id) ?? null;
    if (!panel) { panel = { panel: id, notes: "", lines: [] }; target.panels.push(panel); }
  };
  const describe = (text: string) => {
    const target = currentPage();
    if (!target) { if (!skipping) before++; return; }
    line = null;
    // J5: the first place named on a page is its setting; the note stays as written.
    if (target.setting === undefined) { const setting = settingIn(text); if (setting) target.setting = setting; }
    if (/^NO COPY\.?$/i.test(text)) return;
    // A LAYOUT line (C2) describes the whole page, wherever on the page it is written.
    if (LAYOUT_LINE.test(text)) { target.notes = join(target.notes, text); return; }
    if (panel) panel.notes = join(panel.notes, text); else target.notes = join(target.notes, text);
  };
  // Lettering before any panel heading on a page belongs to its first panel.
  const letter = (cue: CueRead, text = "") => {
    const target = currentPage();
    if (!target) { if (!skipping) before++; return; }
    if (!panel) startPanel(target, "1");
    line = { ...cue, text };
    panel!.lines.push(line);
  };

  for (const paragraph of paragraphs) {
    const type = typeOf(paragraph), text = paragraph.text.trim();
    if (SKIPPED_TYPES.has(type)) continue;
    // A chapter heading, or Final Draft's New Act, starts a chapter on the next page (A5). Plain text
    // reads "CHAPTER TWO: The Harbour" as a cue and its words, so the title may follow as dialogue.
    if (chapterTitleNext && DIALOGUE_TYPES.has(type)) { pendingChapter = text; chapterTitleNext = false; continue; }
    chapterTitleNext = false;
    const chapter = !DIALOGUE_TYPES.has(type) ? CHAPTER_LINE.exec(text) : null;
    if (type === "new act" || chapter) { pendingChapter = chapter ? chapter[1] ?? "" : text.replace(/^\s*(?:CHAPTER|ACT)\s+[\w-]+\s*:?\s*/i, ""); chapterTitleNext = type === "character" && !chapter?.[1]; continue; }
    if (isPageParagraph(paragraph)) {
      const heading = readHeading(text, "PAGE");
      // Final Draft's comic templates leave their instructions below the script, some in the Page
      // element and ending in an example "Page 2". Prose in a Page element, or a page number lower than
      // the last, is not the script: it and what follows are skipped until the next page heading.
      if (!heading && text && typeOf(paragraph) === "page") { warnings.push(`A Page element that is not a page heading ("${text.slice(0, 40)}…") and what follows it were not imported.`); skipping = true; page = null; panel = null; line = null; continue; }
      if (heading?.n != null && heading.n < lastPage) { warnings.push(`Page ${heading.n} comes after page ${lastPage}; it and what follows were not imported, as template examples are not.`); skipping = true; page = null; panel = null; line = null; continue; }
      const n = heading?.n ?? lastPage + 1;
      if (heading?.to && heading.to > n) warnings.push(`Pages ${n}–${heading.to} are written as a spread; their script was imported to page ${n}.`);
      startPage(n);
      // A spread ends on its last page, so a later heading for a page inside it reads as out of order.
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
      // A panel heading typed in the Character element (PANEL 4:) is a panel, not a speaker.
      const misplaced = readHeading(text, "PANEL");
      if (misplaced) {
        const target = currentPage();
        if (!target) { if (!skipping) before++; continue; }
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
        else { const style = styleOfCue(text); if (style) { line.style = style; if (style === "burst" && burstLevelOfCue(text) !== 2) line.intensity = burstLevelOfCue(text); } }
      }
      continue;
    }
    if (type === "sound effects" || type === "sound effect" || type === "sfx") { if (text) letter({ kind: "sfx", speaker: "" }, text.replace(/^(?:SFX|FX)\s*:\s*/i, "")); continue; }
    if (type === "caption") { if (text) letter({ kind: "caption", speaker: "" }, text.replace(/^(?:CAPTION|CAP)\s*:\s*/i, "")); continue; }
    const panelHeading = readHeading(text, "PANEL");
    if (type === "panel" || panelHeading) {
      const target = currentPage();
      if (!target) { if (!skipping) before++; continue; }
      const previous = target.panels.length ? Number(target.panels[target.panels.length - 1].panel) || target.panels.length : 0;
      startPanel(target, String(panelHeading?.n ?? previous + 1));
      if (panelHeading?.rest) describe(panelHeading.rest);
      else if (!panelHeading && text) describe(text);
      continue;
    }
    if (!text) continue;
    // A line of lettering written as one paragraph, as in a Final Draft Action or General element.
    const lettering = letteringLine(text);
    if (lettering) { letter(importCue(lettering.cue), lettering.words); continue; }
    describe(text);
  }

  const shortened: string[] = [];
  for (const item of pages) for (const p of item.panels) {
    if (p.notes.length > PANEL_NOTE_MAX) { p.notes = p.notes.slice(0, PANEL_NOTE_MAX); shortened.push(`page ${item.page}, panel ${p.panel}`); }
    for (const l of p.lines) if (l.text.length > TEXT_MAX) { l.text = l.text.slice(0, TEXT_MAX); shortened.push(`page ${item.page}, panel ${p.panel}`); }
  }
  if (shortened.length) warnings.push(`Text longer than the app holds was shortened on ${[...new Set(shortened)].join("; ")}.`);
  if (before) warnings.push("Text before the first page heading, such as a title page, was not imported.");
  return pages.sort((a, b) => a.page - b.page);
}

/** Reads a script file by its name and text: Final Draft (.fdx), Fountain (.fountain), or plain text. */
export function readScriptFile(name: string, content: string): ImportedScript {
  const warnings: string[] = [];
  const fdx = /\.fdx$/i.test(name) || /^\s*(?:<\?xml[^>]*>\s*)?<FinalDraft\b/.test(content);
  const format = fdx ? "Final Draft" : /\.(?:fountain|spmd)$/i.test(name) ? "Fountain" : "plain text";
  const paragraphs = (fdx ? fdxScriptParagraphs(content) : textScriptParagraphs(content))
    .map(p => (format === "Fountain" && p.type === "Dialogue" ? { ...p, text: fountainMarks(p.text) } : p));
  const pages = readScriptParagraphs(paragraphs, warnings);
  // Prose with no page or panel headings and no lettering is not a script.
  const headed = paragraphs.some(p => p.type.trim().toLowerCase() === "page" || readHeading(p.text, "PAGE"));
  if (!pages.some(page => page.panels.length || (headed && page.notes))) throw new Error("No script was found. Pages start with a heading such as PAGE ONE or PAGE 1, and panels with PANEL 1.");
  return { format, pages, warnings };
}


// A LAYOUT line (C2) describes the whole page, wherever on the page it is written.
export const LAYOUT_LINE = /^\s*LAYOUT\s*:\s*(.+?)\s*$/im;
