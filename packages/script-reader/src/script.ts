// The script and its word balloons are one set of data with two views.
//
// Each page holds its script lines in reading order. A line belongs to a panel and carries its
// balloon's placement, so adding or editing a balloon in the composer is an edit to the script, and
// adding or editing a line in the script puts or changes a balloon on the page. Nothing is copied
// between them, so they cannot drift apart.

export type LineKind = "speech" | "thought" | "whisper" | "caption" | "sfx";
export type Tail = { x: number; y: number };
/** Where a line's balloon sits, as fractions of its panel: x and y are the top-left corner. */
export type BalloonPlacement = { x: number; y: number; w: number; h: number; tail: Tail | null };
/** How a sound effect's letters change size along its curve, in reading order. */
export type SfxScale = "even" | "grow" | "shrink" | "swell";
export const SFX_SCALES: { scale: SfxScale; label: string; hint: string }[] = [
  { scale: "grow", label: "Grows", hint: "Small at the back, growing to the front: a noise coming at us" },
  { scale: "shrink", label: "Shrinks", hint: "Big at the front, shrinking to the back: a noise going away" },
  { scale: "swell", label: "Swells", hint: "Biggest in the middle, smaller both ways: a noise that peaks" },
  { scale: "even", label: "Even", hint: "Every letter the same size" },
];
/**
 * A sound effect set along a curve: a cubic Bézier through four points, given as fractions of the
 * effect's box so the curve moves and resizes with it, and its letters scaled along the curve. The
 * contrast is how many times bigger the largest letter is than the smallest. A hollow effect is
 * white letters outlined in black; otherwise black letters with a white outline.
 */
/** Sound-effect designs by the sound they make (E24), after Blambot and Comicraft. */
export type SfxStyleName = "impact" | "explosion" | "electrical" | "mechanical" | "liquid" | "soft" | "motion" | "incidental";
export const SFX_STYLE_NAMES: { name: SfxStyleName; label: string; hint: string }[] = [
  { name: "impact", label: "Impact", hint: "A punch, a slam, a crash" },
  { name: "explosion", label: "Explosion", hint: "A blast, a boom" },
  { name: "electrical", label: "Electrical", hint: "A zap, a crackle, a buzz" },
  { name: "mechanical", label: "Mechanical", hint: "A clank, a whirr, a click of a gun" },
  { name: "liquid", label: "Liquid", hint: "A splash, a drip, a gurgle" },
  { name: "soft", label: "Soft", hint: "A thud on a pillow, a rustle, a sigh" },
  { name: "motion", label: "Motion", hint: "A whoosh, a zip past" },
  { name: "incidental", label: "Incidental", hint: "A small click or tap, in the dialogue font, with no balloon" },
];
export type SfxEffect = { curve: [Tail, Tail, Tail, Tail]; scale: SfxScale; contrast: number; hollow: boolean };
export const CONTRAST_MIN = 1, CONTRAST_MAX = 4, CURVE_MIN = -3, CURVE_MAX = 4;
/** A gentle arch across the box, growing toward the end: where a curve starts when one is first added. */
export const defaultEffect = (): SfxEffect => ({ curve: [{ x: 0.04, y: 0.85 }, { x: 0.3, y: 0.2 }, { x: 0.7, y: 0.2 }, { x: 0.96, y: 0.85 }], scale: "grow", contrast: 2.5, hollow: false });

/** A speech balloon's style, as letterers name them. Plain speech, the oval, has none. */
export type BalloonStyle = "burst" | "double" | "radio" | "electronic" | "wavy" | "telepathic" | "small" | "sung" | "flatedge" | "softshout" | "flash" | "tremble";
/** Balloon shape families (E25): oval, cathode-ray, rounded rectangle, and tall oval. */
export const SHAPE_FAMILY_IDS = ["oval", "crt", "rounded", "tall"] as const;
export type ShapeFamily = (typeof SHAPE_FAMILY_IDS)[number];
export const isShapeFamily = (value: unknown): value is ShapeFamily => (SHAPE_FAMILY_IDS as readonly unknown[]).includes(value);
/** A burst's strength (E17): raised, shouted (the usual), or screamed. */
export type BurstLevel = 1 | 2 | 3;
/** The two bursts letterers draw: classic, a ring of even, sharp spikes; scalloped, short points joined by inward curves. */
export type BurstKind = "classic" | "scalloped";
export const BURST_KINDS: { kind: BurstKind; label: string; hint: string }[] = [
  { kind: "classic", label: "Classic", hint: "A ring of even, sharp spikes: a shout" },
  { kind: "scalloped", label: "Scalloped", hint: "Short points joined by inward curves: a shout with an edge, less of an explosion" },
];
/**
 * A burst's two rings, each a percentage of the oval fitted round its words: the inner ring, where a classic burst's
 * valleys and a scalloped burst's hollows sit (never inside the words), and the outer ring, where its points reach.
 * Every spike runs out from the balloon's centre. Unset, the middle of each range; a stronger shout reaches further.
 */
export const BURST_INNER = { min: 100, max: 120, usual: 110 } as const;
export const BURST_OUTER = { min: 125, max: 205, usual: 165 } as const;
/** The least the outer ring stands past the inner, so a scallop's hollow always faces outward. */
export const BURST_DEPTH_MIN = 15;
/** How irregular a burst is, from 0, its points spaced in equal divisions all round, to 100, widely varied widths. */
export const BURST_IRREGULAR = { min: 0, max: 100, usual: 0 } as const;
/** How many points a burst has, as a percentage of the usual for its size: from half as many to three times as many. */
export const BURST_POINTS = { min: 50, max: 300, usual: 100 } as const;
const BURST_OUTER_BY_LEVEL: Record<BurstLevel, number> = { 1: 145, 2: BURST_OUTER.usual, 3: 190 };
export type BurstShape = { kind: BurstKind; level: BurstLevel; inner: number; outer: number; irregular: number; points: number };
/** A line's burst as drawn: its kind, strength and two rings, each filled in from the usual where it is unset. */
export function burstShapeOf(line: Pick<ScriptLine, "burstKind" | "burstInner" | "burstOuter" | "burstIrregular" | "burstPoints" | "intensity">): BurstShape {
  const level = line.intensity ?? 2, inner = line.burstInner ?? BURST_INNER.usual;
  return { kind: line.burstKind ?? "classic", level, inner, outer: Math.max(line.burstOuter ?? BURST_OUTER_BY_LEVEL[level], inner + BURST_DEPTH_MIN), irregular: line.burstIrregular ?? BURST_IRREGULAR.usual, points: line.burstPoints ?? BURST_POINTS.usual };
}
export const BURST_LEVELS: { level: BurstLevel; label: string; cue: string; hint: string }[] = [
  { level: 1, label: "Raised", cue: "SHOUT", hint: "A raised voice: short, close spikes" },
  { level: 2, label: "Shouted", cue: "BURST", hint: "A shout: the usual burst" },
  { level: 3, label: "Screamed", cue: "SCREAM", hint: "A scream: long, ragged spikes and bigger type" },
];
/** Each style with its name, the word a script writes after the speaker's name for it, and what it is for. */
export type CaptionRole = "place" | "time" | "text" | "screen" | "note";
export const CAPTION_ROLES: { role: CaptionRole; label: string; hint: string }[] = [
  { role: "place", label: "Place", hint: "Where the scene is: in the book's place style, boxed or open (Blambot)" },
  { role: "time", label: "Time", hint: "When the scene is: in the book's place style" },
  { role: "text", label: "Text message", hint: "A message bubble, aligned by who sent it" },
  { role: "screen", label: "Screen", hint: "Words on a screen or a sign: light type on a dark panel" },
  { role: "note", label: "Handwritten note", hint: "A note in the book's handwriting font, without a box" },
];
export const isCaptionRole = (value: unknown): value is CaptionRole => CAPTION_ROLES.some(r => r.role === value);
/** Roles lettered as something other than a caption box, which leave narration's options behind. */
export const MEDIA_ROLES: CaptionRole[] = ["text", "screen", "note"];
export const BALLOON_STYLES: { style: BalloonStyle; label: string; cue: string; hint: string }[] = [
  { style: "burst", label: "Burst", cue: "BURST", hint: "Jagged, with bold type: shouting or screaming" },
  { style: "double", label: "Double outline", cue: "DOUBLE", hint: "A booming, monstrous, or amplified voice" },
  { style: "radio", label: "Radio", cue: "RADIO", hint: "A spiky edge, italic type, and a lightning tail: radio, phone, or TV" },
  { style: "electronic", label: "Electronic", cue: "ELECTRONIC", hint: "A rounded box with a lightning tail: a computer, robot, or machine voice" },
  { style: "wavy", label: "Weak", cue: "WEAK", hint: "A wavy outline: weak, sick, or in distress" },
  { style: "telepathic", label: "Telepathic", cue: "TELEPATHIC", hint: "A dotted outline: a voice heard in the mind" },
  { style: "small", label: "Small", cue: "SMALL", hint: "Small type with room around it: muttering or an aside" },
  { style: "sung", label: "Sung", cue: "SINGING", hint: "Italic type between music notes: a sung line" },
  { style: "flatedge", label: "Flat-edged", cue: "MENACING", hint: "Straight facets round the text: a cold, menacing voice (Comicraft)" },
  { style: "flash", label: "Flash", cue: "FLASH", hint: "Fine lines radiating round the words, no tail: an inner voice or a shock, as manga draws it (H3)" },
  { style: "tremble", label: "Trembling", cue: "TREMBLING", hint: "A shaking outline: fear (H3)" },
  { style: "softshout", label: "Soft shout", cue: "EXCLAIMS", hint: "An oval with a small burst where the tail meets it: a raised voice short of a shout (Blambot)" },
];
// Words a script may put in parentheses after a speaker's name for each style.
const STYLE_WORDS: [RegExp, BalloonStyle][] = [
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
  [/^(?:SINGING|SINGS|SUNG|SONG|SINGS ALONG)$/, "sung"],
];
/** A burst's strength from its cue: (SHOUT) or (RAISED) is raised, (SCREAM) or (ROAR) screamed, anything else shouted. */
export function burstLevelOfCue(word: string): BurstLevel {
  const plain = word.replace(/[()]/g, "").trim().toUpperCase();
  if (/^(?:RAISED|LOUD|LOUDER|SHOUT|SHOUTS)$/.test(plain)) return 1;
  if (/^(?:SCREAM|SCREAMS|SCREAMING|SCREAMED|ROAR|ROARS|ROARING)$/.test(plain)) return 3;
  return 2;
}
/** The balloon style a cue's parenthetical asks for, such as BURST or (shouting), or null. */
export function styleOfCue(word: string): BalloonStyle | null {
  const plain = word.replace(/[()]/g, "").trim().toUpperCase();
  return STYLE_WORDS.find(([pattern]) => pattern.test(plain))?.[1] ?? null;
}
/** A speech or whisper balloon's tail, chosen apart from its outline (E16). */
export type TailStyle = "curve" | "curve-left" | "curve-right" | "wedge" | "lightning" | "wavy" | "none";
export const TAIL_STYLES: { tail: TailStyle; label: string; hint: string }[] = [
  { tail: "curve", label: "Curved", hint: "Tapered and gently curved: ordinary speech" },
  { tail: "curve-left", label: "Curved left", hint: "Curved, bowing out to the left as it runs to the speaker" },
  { tail: "curve-right", label: "Curved right", hint: "Curved, bowing out to the right as it runs to the speaker" },
  { tail: "wedge", label: "Wedge", hint: "A straight wedge: a shout" },
  { tail: "lightning", label: "Lightning", hint: "A zigzag bolt: a voice through a speaker, radio, or machine" },
  { tail: "wavy", label: "Wavy", hint: "A wavering tail: a weak or unsteady voice" },
  { tail: "none", label: "None", hint: "No tail: the speaker is clear without one" },
];
/** The tail a balloon style has unless another is chosen: a burst's wedge, a transmitted voice's bolt, a weak voice's wavy tail. */
export function usualTail(style: BalloonStyle | null | undefined): TailStyle {
  if (style === "burst") return "wedge";
  if (style === "radio" || style === "electronic") return "lightning";
  if (style === "wavy") return "wavy";
  // A flash balloon (H3) is an inner voice or a shock: manga draws it without a tail.
  if (style === "flash") return "none";
  return "curve";
}

/** Kinds whose balloon can have a squink. */
export const canSquink = (kind: LineKind) => kind === "speech" || kind === "whisper";
/**
 * Kinds that can join the line before them, each only to its like (E13, E35): a speech or whisper balloon to either, a thought
 * balloon to a thought balloon, a caption to a caption. A sound effect never joins.
 */
export const canJoin = (kind: LineKind) => kind === "speech" || kind === "whisper" || kind === "thought" || kind === "caption";
/** Kinds whose connector is a ribbon, with its widths (E38) and a path of its own (E41). Thought balloons are linked by a trail of bubbles instead (E35). */
export const hasRibbon = (kind: LineKind) => canJoin(kind) && kind !== "thought";
/** The kinds a line joins: speech and whisper balloons with each other, thoughts with thoughts, captions with captions (E35). */
const joinFamily = (kind: LineKind) => (kind === "thought" || kind === "caption" ? kind : "speech");
/** Whether a line can be joined at all (E35): a kind that joins, and for a caption, a box of narration, monologue or speech, not an aside or one with a role of its own (E26). */
export const lineJoins = (line: Pick<ScriptLine, "kind" | "aside" | "role">) => canJoin(line.kind) && !(line.kind === "caption" && (line.aside || line.role));
/** What sets two captions apart, so they cannot join (E35): their narrator, or their monologue, editorial or spoken setting (E22). */
export type CaptionDiff = "narrator" | "monologue" | "editorial" | "spoken";
export function captionDiffers(a: ScriptLine, b: ScriptLine): CaptionDiff[] {
  const differs: (CaptionDiff | false)[] = [voiceKey(a.speaker) !== voiceKey(b.speaker) && "narrator", !!a.monologue !== !!b.monologue && "monologue", !!a.editorial !== !!b.editorial && "editorial", !!a.spoken !== !!b.spoken && "spoken"];
  return differs.filter((item): item is CaptionDiff => !!item);
}
const ROLE_NOUN: Record<CaptionRole, string> = { place: "a place caption", time: "a time caption", text: "a text message", screen: "a screen caption", note: "a note" };
/** A line as a noun for a sentence about joins: "a thought balloon", "a place caption", "an aside". */
export function nounOf(line: Pick<ScriptLine, "kind" | "aside" | "role">): string {
  if (line.kind === "caption") return line.role ? ROLE_NOUN[line.role] : line.aside ? "an aside" : "a caption";
  return line.kind === "thought" ? "a thought balloon" : line.kind === "sfx" ? "a sound effect" : line.kind === "whisper" ? "a whisper balloon" : "a speech balloon";
}
const PARTNER: Record<"speech" | "thought" | "caption", string> = { speech: "a speech or whisper balloon", thought: "another thought balloon", caption: "another caption" };
/** What a line of this kind can be joined to, for a sentence: "a speech or whisper balloon", "another thought balloon", "another caption" (E35). */
export const joinPartner = (kind: LineKind) => PARTNER[joinFamily(kind)];

/**
 * A script line. A sound effect may also carry an `effect`: its curve and letter scaling. A speech
 * balloon may have a `style`; a speech or whisper balloon may end its tail in a `squink` (the speaker
 * is behind a wall or door) or be `joined` to the balloon before it by a connector; any balloon but a
 * sound effect may be butted `flat` against its panel border.
 */
export type ScriptLine = {
  id: string; panel: string; kind: LineKind; speaker: string; text: string; balloon: BalloonPlacement;
  effect?: SfxEffect; style?: BalloonStyle; squink?: boolean; joined?: boolean; flat?: boolean;
  /** A tail chosen apart from the balloon's style. Absent, the style's usual tail is drawn. */
  tailStyle?: TailStyle;
  /** A caption of a character's internal monologue, lettered in italic. */
  monologue?: boolean;
  /** The language a balloon is spoken in, such as SPANISH: lettered in angle brackets (E22). */
  language?: string;
  /** An editorial caption, such as a translation note, lettered in italic (E22). */
  editorial?: boolean;
  /** A spoken caption, an off-panel voice: quotation marks open every caption in a run and close the last (E22). */
  spoken?: boolean;
  /** A burst's strength when it is not the usual shout: 1 raised, 3 screamed. */
  intensity?: BurstLevel;
  /** A burst drawn as a scalloped burst, short points joined by inward curves; unset, a classic burst of even spikes. */
  burstKind?: BurstKind;
  /** A burst's inner ring, a percentage of the oval round its words (see BURST_INNER); unset, the usual. */
  burstInner?: number;
  /** A burst's outer ring, where its points reach, a percentage of the oval (see BURST_OUTER); unset, by its strength. */
  burstOuter?: number;
  /** How irregular a burst's spacing is, 0 (equal divisions, the usual) to 100 (widely varied widths). */
  burstIrregular?: number;
  /** How many points a burst has, a percentage of the usual for its size (see BURST_POINTS); unset, the usual. */
  burstPoints?: number;
  /** This balloon's colours, reversal, and glow, over its speaker's defaults (E20). */
  paint?: BalloonPaint;
  /** A placeholder balloon with no words yet, lettered in stand-in words of the book's length (C13). */
  placeholder?: boolean;
  /** Moved by hand, so flowing the page leaves it where it was put (C13). */
  pinned?: boolean;
  /** Reshaped by hand from a corner (#204): the balloon takes the dragged box's size, its words re-wrapped to its proportions. */
  shaped?: boolean;
  /** How this balloon bends the arc a run of connected balloons is lettered along (E31). Absent, the smooth default. */
  sweep?: Sweep;
  /** The width of the connector to the balloon before this one, at each end (E38). Absent, the book's, or the usual even width. */
  taper?: Taper;
  /** The path of the connector to the balloon before this one, beyond what the sweep gives it (E41): extra anchors the sweep passes through, or a path of its own. Absent, the plain sweep. */
  route?: Route;
  /** How wide this balloon's tail opens where it meets the balloon, as a multiple of the usual opening (E39). Absent, the book's, or 1. */
  tailWidth?: number;
  /** How quickly this balloon's tail narrows to its point, 1 being the usual even taper, below it thinner and above it fatter (E39). Absent, the book's, or 1. */
  tailTaper?: number;
  /** A handwritten aside (H3): a caption lettered small and loose beside the art, without a box. */
  aside?: boolean;
  /**
   * A caption's role beyond narration (E26, after Blambot's caption kinds): a place or a time, a text
   * message or a screen, or a handwritten note. Cued CAPTION (PLACE), CAPTION (TIME), TEXT (MARA),
   * SCREEN, and NOTE (MARA); the speaker is the narrator, the sender, or the note's writer.
   */
  role?: CaptionRole;
  /** A drop cap on a monologue or place caption (E26, Blambot); the book may set it for every one. */
  dropCap?: boolean;
  /** This balloon's shape family over the book's (E25). */
  shape?: ShapeFamily;
  /** A double balloon's tail joins its inner outline rather than the outer (E25, Blambot). */
  tailInner?: boolean;
  /** A sound effect's design by the sound it makes (E24). Absent, the plain bold effect. */
  sfxStyle?: SfxStyleName;
  /**
   * A designed sound effect's perspective envelope (E24): the height of its left and right ends against
   * its type, so the word recedes or comes at the reader, each letter still editable type.
   */
  sfxEnvelope?: SfxEnvelope;
  /** A sound effect that breaks its panel's border (E24): it reaches into the gutter, and the gutter mask opens under it. */
  sfxBreak?: boolean;
};
export type SfxEnvelope = { left: number; right: number };
export const ENVELOPE_LIMITS = [0.4, 2] as const;

/**
 * How one balloon of a connected run shapes the sweep (E31), the smooth arc the run's connectors follow
 * through its balloons' centres. The arc leaves each centre along a tangent worked out from the
 * balloon's neighbours. `bend` turns that tangent, in degrees; `before` and `after` are the lengths of
 * the balloon's two handles, toward the balloon before it and the balloon after it, as multiples of
 * the smooth default. All three are relative, so the bend goes where the balloons go. A balloon with
 * no sweep, or one at its defaults, is Auto.
 */
export type Sweep = { bend: number; before: number; after: number };
export const SWEEP_BEND_MAX = 75, SWEEP_REACH = [0.15, 1.5] as const;
/**
 * How wide a connector is at its two ends (E38), as multiples of the usual width, which is 1: `leaves` where
 * it leaves the balloon before it, and `arrives` where it reaches the balloon it is kept on, with a smooth
 * taper along the arc between. It is kept on the later balloon of the pair, as the join is, so it goes where
 * the balloons go. A book may set its own for connectors that have none (`connectorTaper`).
 */
export type Taper = { leaves: number; arrives: number };
export const TAPER_RANGE = [0.15, 2.5] as const;
/** The usual even width at both ends: today's connector. */
export const EVEN_TAPER: Taper = { leaves: 1, arrives: 1 };
/** The look of Fig. 5.48's connector to the next balloon: wide where it leaves, narrow where it arrives. */
export const FIGURE_TAPER: Taper = { leaves: 1.5, arrives: 0.4 };
export const isEvenTaper = (taper: Taper) => taper.leaves === 1 && taper.arrives === 1;
/** A taper as it is kept: each end in range and rounded. Anything unreadable is nothing, and an explicit even width is kept, since it can override a book's taper. */
export function tidyTaper(value: unknown): Taper | undefined {
  if (!isRecord(value)) return undefined;
  const end = (n: unknown) => +Math.min(TAPER_RANGE[1], Math.max(TAPER_RANGE[0], typeof n === "number" && Number.isFinite(n) ? n : 1)).toFixed(2);
  return { leaves: end(value.leaves), arrives: end(value.arrives) };
}
/** The tail's opening and taper (E39): the range each may take as a multiple of the usual, 1. */
export const TAIL_WIDTH_RANGE = [0.4, 2.5] as const, TAIL_TAPER_RANGE = [0.3, 2] as const;
const withinRange = (value: unknown, [low, high]: readonly [number, number]) => (typeof value === "number" && Number.isFinite(value) ? +Math.min(high, Math.max(low, value)).toFixed(2) : undefined);
/** A tail's opening as it is kept: in range and rounded, or nothing when it cannot be read. An explicit 1 is kept, since it can override a book's. */
export const tidyTailWidth = (value: unknown) => withinRange(value, TAIL_WIDTH_RANGE);
/** A tail's taper as it is kept: in range and rounded, or nothing when it cannot be read. */
export const tidyTailTaper = (value: unknown) => withinRange(value, TAIL_TAPER_RANGE);
/** What a balloon's tail looks like now (E39): its opening and taper in force, and whether this balloon sets either itself. */
export type TailRead = { width: number; taper: number; own: boolean; /** The tail's style is one whose taper is its own, a wedge, a wavy tail or a bolt, so the taper changes nothing. */ fixed: boolean; /** The tail runs off the panel to the border, where it keeps its width and is cut flat, so it takes no taper. Set by the page, which knows where the tail ends. */ offPanel?: boolean };
/** The look of a balloon's tail, or nothing when it has none: not a speech or whisper balloon, no tail placed or the style none, or a balloon that shares one speaker's run, which keeps one tail on its first balloon (E30). */
export function tailRead(line: ScriptLine, join: JoinRead | undefined, book: { tailWidth?: number; tailTaper?: number } = {}): TailRead | undefined {
  const style = line.tailStyle ?? usualTail(line.kind === "speech" ? line.style : null);
  if (!canSquink(line.kind) || !line.balloon.tail || style === "none") return undefined;
  // One speaker's run keeps one tail (E30), but a balloon joined across a gutter keeps its own, to say who speaks in the new panel (E34).
  if (line.joined && join?.joins && join.sameSpeaker && !join.across) return undefined;
  return { width: line.tailWidth ?? book.tailWidth ?? 1, taper: line.tailTaper ?? book.tailTaper ?? 1, own: line.tailWidth !== undefined || line.tailTaper !== undefined, fixed: style === "wedge" || style === "wavy" || style === "lightning" };
}
/** What a balloon's connector width is now (E38): the taper in force and whether the balloon sets its own. `merged` is known only from the layout: the pair touch, so there is no connector to set. */
export type TaperRead = { value: Taper; own: boolean; merged?: boolean };
/** The connector width of a joined balloon, or nothing when it has no connector to the balloon before it. The book's taper stands for a balloon with none of its own. */
export const taperRead = (line: ScriptLine, join: JoinRead | undefined, book?: Taper): TaperRead | undefined => (hasRibbon(line.kind) && line.joined && join?.joins ? { value: line.taper ?? book ?? EVEN_TAPER, own: !!line.taper } : undefined);
/** A sweep as it is kept: in range, rounded, and absent when it is the smooth default. Anything unreadable counts as default. */
export function tidySweep(value: Partial<Sweep> | undefined): Sweep | undefined {
  if (!value) return undefined;
  const read = (n: unknown, fallback: number) => (typeof n === "number" && Number.isFinite(n) ? n : fallback);
  const reach = (n: unknown) => +Math.min(SWEEP_REACH[1], Math.max(SWEEP_REACH[0], read(n, 1))).toFixed(2);
  // Adding 0 turns a rounded -0 into 0, so a bend of nothing is the same number in every browser and file.
  const bend = +Math.min(SWEEP_BEND_MAX, Math.max(-SWEEP_BEND_MAX, read(value.bend, 0))).toFixed(1) + 0, before = reach(value.before), after = reach(value.after);
  return bend === 0 && before === 1 && after === 1 ? undefined : { bend, before, after };
}

/**
 * A point a connector's path passes through between its two balloons (E41). It is placed in the frame of the
 * connector's own ends, so it goes where they go: `u` along the line from the first end to the second (0 at the
 * first, 1 at the second) and `v` across it, both in lengths of that line. Its handles are kept as a balloon's
 * sweep keeps its own (E31), turned and stretched from the smooth default: `bend` turns the way the path leaves it,
 * `before` and `after` are the two handles' lengths. A corner has a direction of its own for the way the path
 * arrives, `corner`, turned from the line it arrives along; absent, the anchor is smooth.
 */
export type Anchor = { u: number; v: number; bend: number; before: number; after: number; corner?: number };
/** How many extra anchors a path may take, how far along the line they may lie, how far to either side of it, and how close two may be. */
export const ANCHOR_MAX = 6, ANCHOR_U = [0.08, 0.92] as const, ANCHOR_V = 0.75, ANCHOR_GAP = 0.06;
/**
 * Where a connector's own path leaves one balloon or arrives at another (E41): `at` is the angle round the balloon,
 * in degrees from the line to the other balloon's centre, and `bend` and `reach` turn and stretch the handle there
 * as a sweep's do.
 */
export type Attach = { at: number; bend: number; reach: number };
export const ATTACH_AT = 85;
/** A connector's own path (E41): off the sweep, from where it leaves the first balloon to where it arrives at the second, through its own anchors. */
export type OwnPath = { from: Attach; to: Attach; anchors: Anchor[] };
/**
 * The path of the connector to the balloon before this one, kept on the later balloon as its width is (E41):
 * extra `anchors` the sweep passes through between the two balloons, and an `own` path that takes the
 * connector off the sweep. Both are relative to the two balloons, so they go where the balloons go.
 */
export type Route = { anchors?: Anchor[]; own?: OwnPath };

const clampNumber = (value: unknown, low: number, high: number, fallback: number, places: number) => +Math.min(high, Math.max(low, typeof value === "number" && Number.isFinite(value) ? value : fallback)).toFixed(places) + 0;
/** An anchor as it is kept: in range and rounded. Anything with no readable place is nothing. */
export function tidyAnchor(value: unknown): Anchor | undefined {
  if (!isRecord(value) || typeof value.u !== "number" || typeof value.v !== "number" || !Number.isFinite(value.u) || !Number.isFinite(value.v)) return undefined;
  const anchor: Anchor = {
    u: clampNumber(value.u, ANCHOR_U[0], ANCHOR_U[1], 0.5, 4), v: clampNumber(value.v, -ANCHOR_V, ANCHOR_V, 0, 4),
    bend: clampNumber(value.bend, -SWEEP_BEND_MAX, SWEEP_BEND_MAX, 0, 2), before: clampNumber(value.before, SWEEP_REACH[0], SWEEP_REACH[1], 1, 3), after: clampNumber(value.after, SWEEP_REACH[0], SWEEP_REACH[1], 1, 3),
  };
  if (typeof value.corner === "number" && Number.isFinite(value.corner)) anchor.corner = clampNumber(value.corner, -SWEEP_BEND_MAX, SWEEP_BEND_MAX, 0, 2);
  return anchor;
}
/** A path's anchors as they are kept: each tidy, in order along the path, no two too close, and no more than a path may take. */
export function tidyAnchors(value: unknown): Anchor[] {
  if (!Array.isArray(value)) return [];
  const sorted = value.map(tidyAnchor).filter((anchor): anchor is Anchor => !!anchor).sort((p, q) => p.u - q.u), kept: Anchor[] = [];
  for (const anchor of sorted) if (kept.length < ANCHOR_MAX && (!kept.length || anchor.u - kept[kept.length - 1].u >= ANCHOR_GAP - 1e-9)) kept.push(anchor);
  return kept;
}
/** Where an anchor may be moved to in a list: along the line between its neighbours, never past one, and not too far to either side. */
export function moveAnchor(anchors: Anchor[], index: number, u: number, v: number): Anchor[] {
  const low = (index > 0 ? anchors[index - 1].u + ANCHOR_GAP : ANCHOR_U[0]), high = index < anchors.length - 1 ? anchors[index + 1].u - ANCHOR_GAP : ANCHOR_U[1];
  return anchors.map((anchor, i) => (i === index ? { ...anchor, u: clampNumber(u, Math.min(low, high), high, anchor.u, 4), v: clampNumber(v, -ANCHOR_V, ANCHOR_V, 0, 4) } : anchor));
}
/** The anchors of a connector's route: those the sweep passes through, or those of its own path. */
export const anchorsOf = (route: Route | undefined, own: boolean): Anchor[] => (own ? route?.own?.anchors : route?.anchors) ?? [];
/** A route with the anchors of the sweep, or of the own path, replaced (E41). Nothing at all when that leaves it empty. */
export function withAnchors(route: Route | undefined, own: boolean, anchors: Anchor[]): Route | undefined {
  const next: Route = { ...route };
  if (own) { if (next.own) next.own = { ...next.own, anchors }; } else if (anchors.length) next.anchors = anchors; else delete next.anchors;
  return next.anchors || next.own ? next : undefined;
}
/** A new smooth anchor put into a path's anchors at a place in the frame of its two ends (E41), with the list and the anchor's place in it. Null when the path has all the anchors it may take or the place is too near another. */
export function addAnchor(anchors: Anchor[], at: { u: number; v: number }): { anchors: Anchor[]; index: number } | null {
  const made = tidyAnchor({ u: at.u, v: at.v, bend: 0, before: 1, after: 1 });
  if (!made || anchors.length >= ANCHOR_MAX || anchors.some(anchor => Math.abs(anchor.u - made.u) < ANCHOR_GAP - 1e-9)) return null;
  const list = [...anchors, made].sort((p, q) => p.u - q.u);
  return { anchors: list, index: list.indexOf(made) };
}
/** An attachment as it is kept: in range and rounded. */
export const tidyAttach = (value: unknown): Attach => {
  const given = isRecord(value) ? value : {};
  return { at: clampNumber(given.at, -ATTACH_AT, ATTACH_AT, 0, 2), bend: clampNumber(given.bend, -SWEEP_BEND_MAX, SWEEP_BEND_MAX, 0, 2), reach: clampNumber(given.reach, SWEEP_REACH[0], SWEEP_REACH[1], 1, 3) };
};
/** A connector's route as it is kept: its anchors and its own path tidy, and nothing at all when it has neither. */
export function tidyRoute(value: unknown): Route | undefined {
  if (!isRecord(value)) return undefined;
  const route: Route = {}, anchors = tidyAnchors(value.anchors);
  if (anchors.length) route.anchors = anchors;
  if (isRecord(value.own)) route.own = { from: tidyAttach(value.own.from), to: tidyAttach(value.own.to), anchors: tidyAnchors(value.own.anchors) };
  return route.anchors || route.own ? route : undefined;
}
/** What a balloon's connector path is now (E41): whether the connector to the balloon before it has a path of its own, and how many extra anchors it passes through. `merged` is known only from the layout: the pair touch, so there is no connector to shape. */
export type RouteRead = { own: boolean; anchors: number; merged?: boolean };
/** The path of a joined balloon's connector, or nothing when it has no connector to the balloon before it. */
export const routeRead = (line: ScriptLine, join: JoinRead | undefined): RouteRead | undefined => (hasRibbon(line.kind) && line.joined && join?.joins ? { own: !!line.route?.own, anchors: (line.route?.own ? line.route.own.anchors : line.route?.anchors)?.length ?? 0 } : undefined);

/**
 * A balloon's colours (E20): its fill, outline, and type, as #rrggbb; `reversed` for white type on a
 * black balloon, a menacing or otherworldly voice; and `glow`, a colour for rings round the balloon,
 * for telepathy or power. Each part is optional: a balloon takes what it sets, then its speaker's
 * defaults, then the usual black on white.
 */
export type BalloonPaint = { fill?: string; outline?: string; text?: string; reversed?: boolean; glow?: string };
export const HEX_COLOUR = /^#[0-9a-f]{6}$/i;
/** Reads balloon colours from untrusted data, keeping the parts that can be read; null when none can. */
export function parsePaint(value: unknown): BalloonPaint | null {
  if (!isRecord(value)) return null;
  const paint: BalloonPaint = {};
  for (const part of ["fill", "outline", "text", "glow"] as const) { const colour = value[part]; if (typeof colour === "string" && HEX_COLOUR.test(colour)) paint[part] = colour.toLowerCase(); }
  if (typeof value.reversed === "boolean") paint.reversed = value.reversed;
  return Object.keys(paint).length ? paint : null;
}
/** The key a speaker's default colours are stored under: their name in capitals. */
export const voiceKey = (speaker: string) => speaker.trim().toUpperCase();

/** A line with only the options its kind can have, and none set to false, so saved lines stay small. */
export function tidyLine(line: ScriptLine): ScriptLine {
  const next = { ...line };
  if (next.kind !== "sfx" || !next.effect) delete next.effect;
  if (next.kind !== "speech" || !next.style) delete next.style;
  if (!canSquink(next.kind) || !next.squink) delete next.squink;
  if (!canJoin(next.kind) || !next.joined) delete next.joined;
  const sweep = canJoin(next.kind) ? tidySweep(next.sweep) : undefined;
  if (sweep) next.sweep = sweep; else delete next.sweep;
  // A tail's opening and taper belong to a balloon that can have a tail (E39).
  const width = canSquink(next.kind) ? tidyTailWidth(next.tailWidth) : undefined, shape = canSquink(next.kind) ? tidyTailTaper(next.tailTaper) : undefined;
  if (width !== undefined) next.tailWidth = width; else delete next.tailWidth;
  if (shape !== undefined) next.tailTaper = shape; else delete next.tailTaper;
  // A connector's width belongs to a join that is made (E38), and goes with it.
  const taper = hasRibbon(next.kind) && next.joined ? tidyTaper(next.taper) : undefined;
  if (taper) next.taper = taper; else delete next.taper;
  // So does its path (E41): the extra anchors the sweep passes through and a path of its own.
  const route = hasRibbon(next.kind) && next.joined ? tidyRoute(next.route) : undefined;
  if (route) next.route = route; else delete next.route;
  if (next.kind === "sfx" || !next.flat) delete next.flat;
  if (next.kind !== "caption" || !next.monologue || next.editorial) delete next.monologue;
  if (next.kind !== "caption" || !next.editorial) delete next.editorial;
  if (next.kind !== "caption" || !next.spoken || next.editorial) delete next.spoken;
  if (next.kind === "caption" || next.kind === "sfx" || !next.language?.trim()) delete next.language; else next.language = languageName(next.language);
  // A placeholder becomes a script line the moment it has words (C13).
  if (!next.placeholder || next.text.trim()) delete next.placeholder;
  if (!next.pinned) delete next.pinned;
  if (next.kind === "sfx" || !next.shaped) delete next.shaped;
  if (next.kind !== "caption" || !next.aside) delete next.aside;
  if (next.kind !== "caption" || !isCaptionRole(next.role)) delete next.role;
  if (next.role && MEDIA_ROLES.includes(next.role)) { delete next.monologue; delete next.editorial; delete next.spoken; }
  if (next.kind !== "caption" || !next.dropCap || (next.role && MEDIA_ROLES.includes(next.role))) delete next.dropCap;
  if ((next.kind !== "speech" && next.kind !== "whisper") || !isShapeFamily(next.shape)) delete next.shape;
  if (next.kind !== "speech" || next.style !== "double" || !next.tailInner) delete next.tailInner;
  if (next.kind !== "sfx" || !SFX_STYLE_NAMES.some(item => item.name === next.sfxStyle)) delete next.sfxStyle;
  if (next.kind !== "sfx" || !next.sfxStyle || !next.sfxEnvelope || (next.sfxEnvelope.left === 1 && next.sfxEnvelope.right === 1)) delete next.sfxEnvelope;
  if (next.kind !== "sfx" || !next.sfxBreak) delete next.sfxBreak;
  if (next.kind !== "speech" || next.style !== "burst" || (next.intensity !== 1 && next.intensity !== 3)) delete next.intensity;
  if (next.kind !== "speech" || next.style !== "burst" || next.burstKind !== "scalloped") delete next.burstKind;
  const ring = (value: number | undefined, range: { min: number; max: number }) => (next.kind === "speech" && next.style === "burst" && typeof value === "number" && Number.isFinite(value) ? Math.round(Math.min(range.max, Math.max(range.min, value))) : undefined);
  const inner = ring(next.burstInner, BURST_INNER), outer = ring(next.burstOuter, BURST_OUTER);
  if (inner === undefined) delete next.burstInner; else next.burstInner = inner;
  if (outer === undefined) delete next.burstOuter; else next.burstOuter = outer;
  const irregular = ring(next.burstIrregular, BURST_IRREGULAR);
  if (!irregular) delete next.burstIrregular; else next.burstIrregular = irregular;
  const points = ring(next.burstPoints, BURST_POINTS);
  if (points === undefined || points === BURST_POINTS.usual) delete next.burstPoints; else next.burstPoints = points;
  // A sound effect is not painted; parts set to undefined are cleared; an empty paint is no paint.
  if (next.paint) next.paint = Object.fromEntries(Object.entries(next.paint).filter(([, value]) => value !== undefined)) as BalloonPaint;
  if (next.kind === "sfx" || !next.paint || !Object.keys(next.paint).length) delete next.paint;
  // A tail choice is kept only when it differs from the style's usual tail, so changing the style changes the tail with it.
  if (!canSquink(next.kind) || !next.tailStyle || next.tailStyle === usualTail(next.kind === "speech" ? next.style : null)) delete next.tailStyle;
  return next;
}

export const LINE_KINDS: { kind: LineKind; label: string }[] = [
  { kind: "speech", label: "Speech" },
  { kind: "thought", label: "Thought" },
  { kind: "whisper", label: "Whisper" },
  { kind: "caption", label: "Caption" },
  { kind: "sfx", label: "Sound effect" },
];
/** The most pages a book can have (A5). Kept here, with the other limits the script reader uses. */
export const MAX_PAGES = 400;
/** The longest panel or page description. */
export const PANEL_NOTE_MAX = 4000;
/** The longest setting a page takes (J5). */
export const SETTING_MAX = 80;
export const SPEAKER_MAX = 60;
export const TEXT_MAX = 2000;
/** Balloons may break out of their panel, but not wander off the page. */
export const PLACEMENT_MIN = -1, PLACEMENT_MAX = 2, SIZE_MIN = 0.05;

/** Kinds that point at a speaker. Captions and sound effects have no tail. */
export const hasTail = (kind: LineKind) => kind === "speech" || kind === "thought" || kind === "whisper";
/**
 * Kinds that name someone in the script: the speaker of a balloon, or the narrator of a caption
 * (E7), as in CAPTION (MARA). A sound effect names no one.
 */
export const hasSpeaker = (kind: LineKind) => kind !== "sfx";

/**
 * The key a line's default colours are stored under (E20): the speaker's name for a balloon, and,
 * for a caption with a narrator, the narrator's captions (E7), kept apart from their balloons, as
 * letterers key each narrator's caption boxes to their own colour.
 */
export const voiceKeyOf = (line: Pick<ScriptLine, "kind" | "speaker">): string | null => {
  if (!hasSpeaker(line.kind) || !line.speaker.trim()) return null;
  return line.kind === "caption" ? `${voiceKey(line.speaker)} · CAPTIONS` : voiceKey(line.speaker);
};

// A new balloon's place: stacked down the panel's left side, one per line already there.
export function defaultBalloon(kind: LineKind, indexInPanel: number): BalloonPlacement {
  const y = Math.min(0.06 + indexInPanel * 0.22, 0.7);
  if (kind === "caption") return { x: 0.04, y: Math.min(0.04 + indexInPanel * 0.18, 0.8), w: 0.5, h: 0.14, tail: null };
  if (kind === "sfx") return { x: 0.42, y: 0.5, w: 0.5, h: 0.2, tail: null };
  return { x: 0.06, y, w: 0.44, h: 0.18, tail: { x: 0.24, y: Math.min(y + 0.32, 0.95) } };
}

/** The next free line ID on a page. IDs never change, so a balloon keeps its line through edits. */
export function nextLineId(lines: ScriptLine[]): string {
  return String(lines.reduce((max, line) => Math.max(max, Number(line.id) || 0), 0) + 1);
}

const panelIndex = (order: string[], panel: string) => { const i = order.indexOf(panel); return i < 0 ? order.length : i; };

/** Lines in reading order: by panel, keeping their order within each panel. Lines for panels the layout lacks go last. */
export function inPanelOrder(lines: ScriptLine[], panelOrder: string[]): ScriptLine[] {
  return lines.map((line, i) => ({ line, i })).sort((a, b) => panelIndex(panelOrder, a.line.panel) - panelIndex(panelOrder, b.line.panel) || a.i - b.i).map(({ line }) => line);
}

/** Adds a line at the end of its panel's lines, with a balloon placed for it. */
export function addLine(lines: ScriptLine[], panelOrder: string[], panel: string, kind: LineKind, speaker = "", text = ""): { lines: ScriptLine[]; id: string } {
  const id = nextLineId(lines);
  const inPanel = lines.filter(line => line.panel === panel).length;
  const line: ScriptLine = { id, panel, kind, speaker: hasSpeaker(kind) ? speaker : "", text, balloon: defaultBalloon(kind, inPanel) };
  return { lines: inPanelOrder([...lines, line], panelOrder), id };
}

export function updateLine(lines: ScriptLine[], id: string, patch: Partial<Omit<ScriptLine, "id">>): ScriptLine[] {
  const result = lines.map(line => {
    if (line.id !== id) return line;
    const next = { ...line, ...patch };
    // A line that changes to a sound effect loses its speaker; one that changes to a caption keeps the
    // name as its narrator (E7). Captions and sound effects lose their tail; speech, thought, and
    // whisper gain one.
    if (patch.kind && patch.kind !== line.kind) {
      if (!hasSpeaker(next.kind)) next.speaker = "";
      next.balloon = { ...next.balloon, tail: hasTail(next.kind) ? next.balloon.tail ?? defaultBalloon(next.kind, 0).tail : null };
    }
    // Options the new kind cannot have go; setting one to undefined or false clears it.
    return tidyLine(next);
  });
  // A sweep (E31) is shaped for the run it was made in, and so is every path in it (E41). Joining or
  // unjoining a balloon, or changing what it is, changes the runs around it, so the sweeps and paths of
  // every balloon in them go back to Auto.
  const was = lines.find(line => line.id === id), now = result.find(line => line.id === id);
  if (!was || !now || (!!was.joined === !!now.joined && was.kind === now.kind)) return result;
  const reset = new Set([...chainAround(lines, id), ...chainAround(result, id)]);
  return result.map(line => (reset.has(line.id) ? withoutRun(line) : line));
}

/** A line with the shape of its run put back: no sweep, and no extra anchors or own path on its connector (E31, E41). */
const withoutRun = (line: ScriptLine): ScriptLine => { if (!line.sweep && !line.route) return line; const next = { ...line }; delete next.sweep; delete next.route; return next; };
/** A line with its sweep put back to Auto (E31): no bend, and no extra anchors on its connector. A connector's own path is left, since it is off the sweep (E41). */
const withoutBends = (line: ScriptLine): ScriptLine => {
  if (!line.sweep && !line.route?.anchors) return line;
  const next = { ...line };
  delete next.sweep;
  if (line.route?.anchors) { const rest = { ...line.route }; delete rest.anchors; if (rest.own) next.route = rest; else delete next.route; }
  return next;
};

/**
 * The lines in the chain of joins a line is part of, read from the `joined` marks and the order alone: itself when it is in none.
 * A joined line is linked to the line before it in its panel, or, the first line of its panel, to the line stored just before it,
 * the last of the panel before (E34). Without the layout a gutter's neighbours are not known, so a chain is followed across every
 * gutter, which can only put back a little more than needed.
 */
function chainAround(lines: ScriptLine[], id: string): string[] {
  const at = lines.findIndex(line => line.id === id);
  if (at < 0) return [];
  const back = lines.map((line, i) => {
    if (!line.joined || !canJoin(line.kind)) return -1;
    let j = i - 1;
    while (j >= 0 && lines[j].panel !== line.panel) j--;
    const to = j >= 0 ? j : i - 1;
    return to >= 0 && canJoin(lines[to].kind) ? to : -1;
  });
  const chain = new Set([at]);
  for (let grew = true; grew;) {
    grew = false;
    back.forEach((to, i) => { if (to >= 0 && chain.has(i) !== chain.has(to)) { chain.add(i); chain.add(to); grew = true; } });
  }
  return [...chain].sort((a, b) => a - b).map(i => lines[i].id);
}

export const removeLine = (lines: ScriptLine[], id: string) => lines.filter(line => line.id !== id);

/** Swaps a line with the one before or after it in the same panel. */
export function moveLine(lines: ScriptLine[], id: string, step: -1 | 1): ScriptLine[] {
  const at = lines.findIndex(line => line.id === id);
  if (at < 0) return lines;
  let other = at + step;
  while (other >= 0 && other < lines.length && lines[other].panel !== lines[at].panel) other += step;
  if (other < 0 || other >= lines.length) return lines;
  const next = [...lines];
  [next[at], next[other]] = [next[other], next[at]];
  return next;
}

/** Moves a line to the end of another panel's lines, with a fresh balloon place in that panel. */
export function setLinePanel(lines: ScriptLine[], panelOrder: string[], id: string, panel: string): ScriptLine[] {
  const line = lines.find(item => item.id === id);
  if (!line || line.panel === panel) return lines;
  const inPanel = lines.filter(item => item.panel === panel).length;
  const moved = { ...line, panel, balloon: defaultBalloon(line.kind, inPanel) };
  return inPanelOrder([...lines.filter(item => item.id !== id), moved], panelOrder);
}

/** Which way a book reads across its pages (H2): left to right, or right to left, as manga does. */
type Reading = "ltr" | "rtl";

// How far across its panel a balloon's centre sits from the side the reader enters: from the left, or
// from the right in a right-to-left book, which is drawn as the mirror of its layout (H2).
const across = (balloon: BalloonPlacement, reading: Reading) => (reading === "rtl" ? 1 - (balloon.x + balloon.w / 2) : balloon.x + balloon.w / 2);

// Whether a line is read in turn with the others in its panel (E2). Balloons and captions are. A sound
// effect is part of the picture, set where the sound comes from, so the order check leaves it out.
const readInTurn = (line: Pick<ScriptLine, "kind">) => line.kind !== "sfx";

// Balloons and captions that sit before the one the script puts ahead of them in the same panel, read
// top to bottom and then left to right, or right to left in a right-to-left book. Balloons whose tops
// are within a tenth of the panel of each other count as level. Sound effects are left out, so a
// balloon is read against the balloon or caption before it, past any effect between them.
export function readingOrderProblems(lines: ScriptLine[], reading: Reading = "ltr"): Set<string> {
  const problems = new Set<string>(), read = lines.filter(readInTurn);
  for (let i = 1; i < read.length; i++) {
    const before = read[i - 1], line = read[i];
    if (before.panel !== line.panel) continue;
    const level = Math.abs(line.balloon.y - before.balloon.y) < 0.1;
    if (line.balloon.y < before.balloon.y - 0.1 || (level && across(line.balloon, reading) < across(before.balloon, reading))) problems.add(line.id);
  }
  return problems;
}

/** Whether balloon `a` reads before `b` in the same panel: higher first, then, when level, left first, or right first in a right-to-left book. */
export const readsBefore = (a: BalloonPlacement, b: BalloonPlacement, reading: Reading = "ltr") => a.y < b.y - 0.1 || (Math.abs(a.y - b.y) <= 0.1 && across(a, reading) < across(b, reading));

/** The lines as the page reads them (E30): by panel in the layout's order, leaving out lines whose panel it lacks. */
export const readingLines = (lines: ScriptLine[], panelOrder: string[]): ScriptLine[] => inPanelOrder(lines, panelOrder).filter(line => panelOrder.includes(line.panel));

/**
 * The gutters a join may cross (E34), as `before>after` pairs of panel IDs: each panel read just after one it lies beside along
 * the tier, or on a tier below. `gutterJoins` in `app/layouts.ts` reads them from a layout. Without them a join stays in its panel.
 */
export type Gutters = ReadonlySet<string>;
export const gutterKey = (before: string, after: string) => `${before}>${after}`;

/**
 * What a balloon's join does (E13, E30): the line it joins and whether the two share a speaker, or why
 * it joins nothing. A join looks only at the line just before it as the page reads, and that must be a
 * line of its own kind in the same panel (E35: speech or whisper, a thought, or a caption that reads as the same voice), or,
 * for the first line of a panel, in the panel read just before it when the two are neighbours (E34, `across`). `own` is a line that is never joined
 * balloon itself, `panel` one whose panel the layout lacks, `before` one whose line before it is a thought,
 * a caption, or a sound effect. Without the gutters, `first` is one with nothing before it in its panel.
 * With them, `start` is the first line on the page; for the first line of a panel, `gap` is one whose
 * panel read just before it (`panel`) holds no line, and `apart` one whose panel read just before it
 * (`panel`) is neither beside it nor on a tier above it.
 */
export type JoinRead =
  | { joins: true; to: ScriptLine; sameSpeaker: boolean; across?: true }
  | { joins: false; why: "own" | "panel" | "first" | "start" | "gap" | "apart" | "before" | "kind" | "match"; before?: ScriptLine; panel?: string; line?: ScriptLine; differs?: CaptionDiff[] };

/**
 * What joining `line` would do, or does when it is joined, whether or not it is: so the layout draws it,
 * the controls say why it cannot be ticked, and the proof lists a tick that does nothing, from one answer.
 * Speakers are the same when their names match ignoring case and surrounding spaces; two unnamed
 * balloons are the same, and a named balloon after an unnamed one is not. Given the page's `gutters`, the
 * first balloon of a panel may join the last line of the panel read before it (E34).
 */
export function joinOf(lines: ScriptLine[], panelOrder: string[], line: ScriptLine, gutters?: Gutters): JoinRead {
  if (!lineJoins(line)) return { joins: false, why: "own", line };
  const reading = readingLines(lines, panelOrder), at = reading.findIndex(item => item.id === line.id);
  return at < 0 ? { joins: false, why: "panel" } : joinAt(reading, at, panelOrder, gutters);
}

// What joining the line at `at` of the page as it reads does: the one rule behind joinOf and the runs.
function joinAt(reading: ScriptLine[], at: number, panelOrder: string[], gutters?: Gutters): JoinRead {
  const line = reading[at], before = reading[at - 1];
  if (!lineJoins(line)) return { joins: false, why: "own", line };
  if (!before) return { joins: false, why: gutters ? "start" : "first" };
  const across = before.panel !== line.panel;
  if (across && !gutters) return { joins: false, why: "first" };
  if (across) {
    // A join crosses one gutter, to the panel read just before its own, and only when that panel is a neighbour (E34).
    const previous = panelOrder[panelOrder.indexOf(line.panel) - 1];
    if (before.panel !== previous) return { joins: false, why: "gap", before, panel: previous };
    if (!gutters!.has(gutterKey(before.panel, line.panel))) return { joins: false, why: "apart", before, panel: previous };
  }
  if (!lineJoins(before)) return { joins: false, why: "before", before };
  // Like joins like (E35), and a caption joins only one that reads as the same voice.
  if (joinFamily(before.kind) !== joinFamily(line.kind)) return { joins: false, why: "kind", before, line };
  const differs = line.kind === "caption" ? captionDiffers(before, line) : [];
  if (differs.length) return { joins: false, why: "match", before, line, differs };
  return { joins: true, to: before, sameSpeaker: voiceKey(before.speaker) === voiceKey(line.speaker), ...(across ? { across: true as const } : {}) };
}

/**
 * The runs of connected balloons on a page (E31): each a chain of two or more lines of one kind (E35)
 * in one panel, every one but the first joined to the one before it by a join that does something, in
 * the order the page reads; given the page's `gutters`, a run goes on across a gutter where a join crosses
 * one (E34). Whether neighbours touch and merge or stand apart with a connector between them is the
 * layout's to say; either way they are one run, and one sweep passes through all their centres.
 */
export function runsOf(lines: ScriptLine[], panelOrder: string[], gutters?: Gutters): ScriptLine[][] {
  const reading = readingLines(lines, panelOrder), runs: ScriptLine[][] = [];
  let run: ScriptLine[] = [];
  reading.forEach((line, at) => {
    if (line.joined && joinAt(reading, at, panelOrder, gutters).joins) { if (!run.length) run.push(reading[at - 1]); run.push(line); return; }
    if (run.length) runs.push(run);
    run = [];
  });
  if (run.length) runs.push(run);
  return runs;
}

/** What a balloon has to shape (E31): the run it is part of, empty when it has no connector before or after it, and whether any of the run's balloons bend the sweep or give it extra anchors (E41). */
export type SweepRead = { run: ScriptLine[]; bent: boolean };
export function sweepOf(lines: ScriptLine[], panelOrder: string[], line: ScriptLine, gutters?: Gutters): SweepRead {
  const run = runsOf(lines, panelOrder, gutters).find(item => item.some(member => member.id === line.id)) ?? [];
  return { run, bent: run.some(member => !!member.sweep || !!member.route?.anchors) };
}

// The lines of every run that has a line in `ids`, and those lines themselves.
function runMembers(lines: ScriptLine[], panelOrder: string[], ids: Iterable<string>, gutters?: Gutters): Set<string> {
  const wanted = new Set(ids), members = new Set(wanted);
  for (const run of runsOf(lines, panelOrder, gutters)) if (run.some(member => wanted.has(member.id))) run.forEach(member => members.add(member.id));
  return members;
}

/** Puts back to Auto the sweep of every run that has a line in `ids`, and of those lines themselves (E31): no bend, and no extra anchors (E41). A connector's own path is off the sweep and stays. Given the page's `gutters`, a run across a gutter is put back whole (E34). */
export function resetSweeps(lines: ScriptLine[], panelOrder: string[], ids: Iterable<string>, gutters?: Gutters): ScriptLine[] {
  const reset = runMembers(lines, panelOrder, ids, gutters);
  return lines.map(line => (reset.has(line.id) ? withoutBends(line) : line));
}

/** Puts back everything the shape of a run was given, for every run that has a line in `ids` (E31, E41): the sweeps, the extra anchors and the own paths. For a change to the run itself, such as flowing the page. Given the page's `gutters`, a run across a gutter is put back whole (E34). */
export function resetRuns(lines: ScriptLine[], panelOrder: string[], ids: Iterable<string>, gutters?: Gutters): ScriptLine[] {
  const reset = runMembers(lines, panelOrder, ids, gutters);
  return lines.map(line => (reset.has(line.id) ? withoutRun(line) : line));
}

/** Takes a connector off the sweep and back onto it (E41): its own path is dropped, and its extra anchors on the sweep are as they were. */
export function followSweep(lines: ScriptLine[], id: string): ScriptLine[] {
  return lines.map(line => {
    if (line.id !== id || !line.route?.own) return line;
    const next = { ...line }, rest = { ...line.route };
    delete rest.own;
    if (rest.anchors) next.route = rest; else delete next.route;
    return next;
  });
}

const DIFF_WORDS: Record<CaptionDiff, string> = { narrator: "its narrator", monologue: "its monologue setting", editorial: "its editorial setting", spoken: "its spoken setting" };
/** A list as a sentence reads it: "a", "a and b", "a, b and c". */
const listed = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
/** Why a join does nothing, as a clause to follow "does nothing:" in a note or a proof message (E30). */
export function joinWhy(read: Extract<JoinRead, { joins: false }>): string {
  switch (read.why) {
    case "own": return read.line ? `${nounOf(read.line)} is never joined` : "only a speech, whisper or thought balloon or a caption can be joined";
    case "panel": return "its panel is not in this layout";
    case "first": return "it is the first line in its panel";
    case "start": return "it is the first line on the page";
    case "gap": return `it is the first line in its panel, and panel ${read.panel ?? "?"}, read just before it, has no line to join across to`;
    case "apart": return `it is the first line in its panel, and panel ${read.panel ?? "?"}, read just before, is neither beside this panel nor on the tier above it, so a join cannot cross to it`;
    case "before": return `the line before it is ${read.before ? nounOf(read.before) : "not a balloon"}, which cannot be joined`;
    case "kind": return `the line before it is ${read.before ? nounOf(read.before) : "not a balloon"}, and ${read.line ? nounOf(read.line) : "a line"} joins only ${PARTNER[joinFamily(read.line?.kind ?? "speech")]}`;
    case "match": return `the caption before it differs in ${listed((read.differs ?? []).map(item => DIFF_WORDS[item]))}`;
  }
}

/**
 * Whether two balloons can be connected on the page, and which of them comes first (E32). A join is always
 * to the line just before it, so the two connect with the later one joined to the earlier. When they are not
 * neighbours in the panel's lines the later line moves up to follow the earlier (`moves`), and the page
 * reads as it did before except for that one line. `self` is a balloon dropped on itself, `kind` a line
 * that is never joined, `unlike` two lines of different kinds and `match` two captions that differ (E35), `panel` balloons in different panels (a join across a gutter, E34, is made with the join box, not by dragging), and `already`
 * two balloons that are connected.
 */
export type ConnectRead =
  | { connects: true; first: ScriptLine; second: ScriptLine; moves: boolean }
  | { connects: false; why: "self" | "kind" | "unlike" | "match" | "panel" | "already"; line?: ScriptLine; other?: ScriptLine; differs?: CaptionDiff[] };

export function connectOf(lines: ScriptLine[], panelOrder: string[], fromId: string, toId: string): ConnectRead {
  if (fromId === toId) return { connects: false, why: "self" };
  const reading = readingLines(lines, panelOrder), a = reading.findIndex(line => line.id === fromId), b = reading.findIndex(line => line.id === toId);
  if (a < 0 || b < 0) return { connects: false, why: "panel" };
  const from = reading[a], to = reading[b], unjoinable = [to, from].find(line => !lineJoins(line));
  if (unjoinable) return { connects: false, why: "kind", line: unjoinable };
  if (joinFamily(from.kind) !== joinFamily(to.kind)) return { connects: false, why: "unlike", line: from, other: to };
  const differs = from.kind === "caption" ? captionDiffers(from, to) : [];
  if (differs.length) return { connects: false, why: "match", differs };
  if (from.panel !== to.panel) return { connects: false, why: "panel" };
  const first = a < b ? from : to, second = a < b ? to : from, gap = Math.abs(a - b);
  if (gap === 1 && second.joined) return { connects: false, why: "already" };
  return { connects: true, first, second, moves: gap > 1 };
}

/** Why two balloons cannot be connected, as a sentence for the page (E32), or an empty one when a balloon is dropped on itself. */
export function connectWhy(read: Extract<ConnectRead, { connects: false }>): string {
  switch (read.why) {
    case "self": return "";
    case "kind": { const noun = read.line ? nounOf(read.line) : "that line"; return `${noun.charAt(0).toUpperCase()}${noun.slice(1)} cannot be connected: it is never joined`; }
    case "unlike": { const a = read.line ? nounOf(read.line) : "this line", b = read.other ? nounOf(read.other) : "that line"; return `${a.charAt(0).toUpperCase()}${a.slice(1)} and ${b} cannot be connected: speech joins speech, a thought a thought, and a caption a caption`; }
    case "match": return `These captions cannot be connected: they differ in ${listed((read.differs ?? []).map(item => DIFF_WORDS[item].replace("its ", "their ")))}`;
    case "panel": return "These balloons are in different panels. Dragging connects balloons in one panel; to join across a gutter, tick Join to the balloon before on the first balloon of the later panel";
    case "already": return "These two balloons are already connected";
  }
}

/** What connecting two balloons will do, for the page to say while one is dragged over the other (E32). */
export const connectDoes = (read: Extract<ConnectRead, { connects: true }>) => (read.moves ? "Connect them (the later line moves up to follow the earlier in the script)" : "Connect them");

/**
 * Connects two balloons (E32): the later one is joined to the earlier, and moved up to follow it in the
 * script when the two are not already neighbours, so a join stays what it always was, to the line before.
 * A balloon dropped into the middle of a run is spliced in, and the balloon after it joins it. Every run
 * the two were in, and every run they are in now, goes back to Auto: a sweep is bent for the run it was
 * made in (E31). Returns `lines` itself when the two cannot be connected.
 */
export function connectLines(lines: ScriptLine[], panelOrder: string[], fromId: string, toId: string): ScriptLine[] {
  const read = connectOf(lines, panelOrder, fromId, toId);
  if (!read.connects) return lines;
  const { first, second } = read, reset = new Set([...chainAround(lines, first.id), ...chainAround(lines, second.id)]);
  let next = lines;
  if (read.moves) {
    const rest = lines.filter(line => line.id !== second.id), at = rest.findIndex(line => line.id === first.id);
    next = [...rest.slice(0, at + 1), second, ...rest.slice(at + 1)];
  }
  next = next.map(line => (line.id === second.id ? tidyLine({ ...line, joined: true }) : line));
  for (const id of [...chainAround(next, first.id), ...chainAround(next, second.id)]) reset.add(id);
  return next.map(line => (reset.has(line.id) ? withoutRun(line) : line));
}

/**
 * The balloons that joining a speaker's runs would join (E33): each speech, whisper or thought balloon not yet joined whose line
 * just before it, as the page reads, is a speech or whisper balloon in the same panel from the same speaker, and that
 * speaker named. Unnamed balloons are never joined, though E30 counts two of them as one speaker, so a panel's seeded
 * placeholders (C20) stay apart; a join already made is left as it is.
 */
export function speakerRunJoins(lines: ScriptLine[], panelOrder: string[]): string[] {
  const reading = readingLines(lines, panelOrder);
  return reading.flatMap((line, at) => {
    if (line.joined || !voiceKey(line.speaker) || line.kind === "caption") return [];
    const read = joinAt(reading, at, panelOrder);
    return read.joins && read.sameSpeaker ? [line.id] : [];
  });
}

/** What joining a speaker's runs does, for its button beside Flow and its answer in the proof (E33). */
export const JOIN_RUNS = {
  label: "Join each speaker's runs",
  hint: "Joins every speech, whisper or thought balloon to the one before it in its panel when both are from the same named speaker, a thought only to a thought. Unnamed balloons, other speakers' balloons and joins already made are left as they are, and nothing moves until the page is flowed. Undo takes it back.",
} as const;

/**
 * Joins a speaker's runs (E33): every balloon `speakerRunJoins` names is joined to the balloon before it, as ticking its
 * join box does, and every run that changes goes back to Auto (E31, E41). It only sets joins: the balloons stay where
 * they are until the page is flowed. One change, so one Undo step; `lines` itself when there is nothing to join.
 */
export function joinSpeakerRuns(lines: ScriptLine[], panelOrder: string[]): ScriptLine[] {
  const ids = new Set(speakerRunJoins(lines, panelOrder));
  if (!ids.size) return lines;
  const joined = lines.map(line => (ids.has(line.id) ? tidyLine({ ...line, joined: true }) : line));
  const reset = new Set([...ids].flatMap(id => [...chainAround(lines, id), ...chainAround(joined, id)]));
  return joined.map(line => (reset.has(line.id) ? withoutRun(line) : line));
}

// Puts a line into its panel's lines where its balloon reads, before the first balloon it reads before.
function insertByPosition(lines: ScriptLine[], panelOrder: string[], line: ScriptLine, reading: Reading): ScriptLine[] {
  const ordered = inPanelOrder(lines, panelOrder), reads = (other: ScriptLine) => other.panel === line.panel && readsBefore(line.balloon, other.balloon, reading);
  // A balloon or caption never goes ahead of one it does not read before: the order check (E2) reads those in turn and leaves
  // sound effects out, so an effect set low in the panel must not pull it ahead of balloons above it. Past those, it goes
  // before the first line it reads before, as a sound effect does anywhere in its panel.
  const next = readInTurn(line) ? ordered.findIndex(other => readInTurn(other) && reads(other)) : -1;
  const from = readInTurn(line) ? ordered.findLastIndex((other, i) => other.panel === line.panel && readInTurn(other) && (next < 0 || i < next)) + 1 : 0;
  const before = ordered.findIndex((other, i) => i >= from && reads(other));
  if (before >= 0) return [...ordered.slice(0, before), line, ...ordered.slice(before)];
  return inPanelOrder([...ordered, line], panelOrder);
}

/**
 * Adds a line for a balloon placed on the page, at the place in the script where it reads: a
 * balloon dropped above the panel's others comes before them, and so does one dropped level with
 * them on the side the reader enters from, the right in a right-to-left book.
 */
export function placeLine(lines: ScriptLine[], panelOrder: string[], panel: string, kind: LineKind, balloon: BalloonPlacement, reading: Reading = "ltr"): { lines: ScriptLine[]; id: string } {
  const id = nextLineId(lines);
  return { lines: insertByPosition(lines, panelOrder, { id, panel, kind, speaker: "", text: "", balloon: { ...balloon, tail: hasTail(kind) ? balloon.tail : null } }, reading), id };
}

/** Moves a line's balloon into another panel, and its line with it, to where it reads there in the book's direction. */
export function moveLineTo(lines: ScriptLine[], panelOrder: string[], id: string, panel: string, balloon: BalloonPlacement, reading: Reading = "ltr"): ScriptLine[] {
  const line = lines.find(item => item.id === id);
  if (!line) return lines;
  if (line.panel === panel) return updateLine(lines, id, { balloon });
  return insertByPosition(lines.filter(item => item.id !== id), panelOrder, { ...line, panel, balloon }, reading);
}

/** Adds a line straight after another, in the same panel, as pressing Enter after dialogue does. */
export function addLineAfter(lines: ScriptLine[], panelOrder: string[], afterId: string, kind: LineKind = "speech"): { lines: ScriptLine[]; id: string } {
  const after = lines.find(line => line.id === afterId);
  if (!after) return { lines, id: "" };
  const result = addLine(lines, panelOrder, after.panel, kind);
  const added = result.lines.find(line => line.id === result.id)!;
  const rest = result.lines.filter(line => line.id !== result.id);
  rest.splice(rest.findIndex(line => line.id === afterId) + 1, 0, added);
  return { lines: rest, id: result.id };
}

// A character cue as typed in a script: the speaker's name, with (THOUGHT) or (WHISPER) after it
// for those kinds, or a balloon style such as (BURST) or (RADIO), or CAPTION or SFX on its own.
// The line's kind and balloon style follow the cue.
const CUE_KINDS: [RegExp, LineKind][] = [[/\s*\((THOUGHT|THINKS|THINKING)\)$/i, "thought"], [/\s*\((WHISPER|WHISPERS|WHISPERING)\)$/i, "whisper"]];
// A caption marked as a character's internal monologue, which letterers set in italic.
const MONOLOGUE_WORD = /^(?:MONOLOGUE|INTERNAL|INTERNAL MONOLOGUE|INNER|THOUGHTS?)$/i;
// Blambot's other two caption roles (E22): an editor's note, and a spoken caption for an off-panel voice.
const EDITOR_WORD = /^(?:EDITOR|EDITORIAL|EDITOR['’]?S NOTE|ED\.? NOTE)$/i;
const SPOKEN_WORD = /^(?:SPOKEN|VOICE|VOICE[- ]OVER|V\.?O\.?)$/i;
const PLACE_WORD = /^(?:PLACE|LOCATION|LOCALE|SETTING)$/i, TIME_WORD = /^(?:TIME|DATE|TIME STAMP|TIMESTAMP)$/i;
/** The cues of the roles lettered apart from a caption box (E26): TEXT (MARA), SCREEN, NOTE (MARA). */
export const MEDIA_CUE = /^(TEXT|TEXTS|TEXT MESSAGE|SMS|SCREEN|ON SCREEN|NOTE|HANDWRITTEN NOTE|HANDWRITING)(?:\s*\((.*)\))?$/i;
export function mediaRole(word: string): CaptionRole { const w = word.toUpperCase(); return /SCREEN/.test(w) ? "screen" : /NOTE|HANDWRIT/.test(w) ? "note" : "text"; }
// A language a line is spoken in, written IN SPANISH among a cue's parentheses (E22).
const LANGUAGE_WORD = /^IN ([A-Z][A-Z'’ -]{0,30})$/i;
/** A language's name as cues and translation notes write it: SPANISH. */
export const languageName = (name: string) => name.trim().replace(/\s+/g, " ").toUpperCase();

export type CueRead = { kind: LineKind; speaker: string; style?: BalloonStyle; monologue?: boolean; intensity?: BurstLevel; language?: string; editorial?: boolean; spoken?: boolean; role?: CaptionRole; joined?: boolean };

// A join written in a cue (E36): JOINED among the parentheses, for a balloon joined to the one before it,
// one speaker's run or a conversation alike. LINKED and CONNECTED read the same. CONT'D is left as scripts
// use it, for speech continued after action, and never joins.
const JOINED_WORD = /^(?:JOINED|JOIN|LINKED|CONNECTED)$/i;
/** The word a cue carries for a joined balloon (E36). */
export const JOINED_CUE = "JOINED";

/** A cue with JOINED taken out of its parentheses (E36), and whether it was there. */
export function splitJoined(cue: string): { cue: string; joined: boolean } {
  const extension = /\s*\(([^()]*)\)\s*$/.exec(cue);
  if (!extension) return { cue, joined: false };
  const parts = extension[1].split(",").map(part => part.trim()).filter(Boolean), rest = parts.filter(part => !JOINED_WORD.test(part));
  if (rest.length === parts.length) return { cue, joined: false };
  const head = cue.slice(0, extension.index);
  return { cue: rest.length ? `${head} (${rest.join(", ")})` : head, joined: true };
}

/**
 * A caption cue's parentheses, as its narrator and its role: CAPTION (MARA), CAPTION (MARA, MONOLOGUE)
 * (E7), CAPTION (EDITOR), or CAPTION (SPOKEN, MARA) (E22).
 */
export function captionCue(inside: string): { speaker: string; monologue?: boolean; editorial?: boolean; spoken?: boolean; role?: CaptionRole } {
  const parts = inside.split(",").map(part => part.trim()).filter(Boolean);
  const role = (re: RegExp) => parts.some(part => re.test(part));
  const speaker = parts.filter(part => !MONOLOGUE_WORD.test(part) && !EDITOR_WORD.test(part) && !SPOKEN_WORD.test(part) && !PLACE_WORD.test(part) && !TIME_WORD.test(part)).join(", ");
  const read: { speaker: string; monologue?: boolean; editorial?: boolean; spoken?: boolean; role?: CaptionRole } = { speaker };
  // E26: a place or time caption.
  if (role(PLACE_WORD)) read.role = "place"; else if (role(TIME_WORD)) read.role = "time";
  if (role(EDITOR_WORD)) read.editorial = true;
  else { if (role(MONOLOGUE_WORD)) read.monologue = true; if (role(SPOKEN_WORD)) read.spoken = true; }
  return read;
}

/** A cue with IN SPANISH taken out of its parentheses, and the language it named. */
export function splitLanguage(cue: string): { cue: string; language?: string } {
  const extension = /\s*\(([^()]*)\)\s*$/.exec(cue);
  if (!extension) return { cue };
  const parts = extension[1].split(",").map(part => part.trim()).filter(Boolean), found = parts.find(part => LANGUAGE_WORD.test(part));
  if (!found) return { cue };
  const rest = parts.filter(part => part !== found), head = cue.slice(0, extension.index);
  return { cue: rest.length ? `${head} (${rest.join(", ")})` : head, language: languageName(LANGUAGE_WORD.exec(found)![1]) };
}

export function parseCue(typed: string): CueRead {
  const split = splitJoined(typed), { cue, language } = splitLanguage(split.cue);
  const read = parseCueWithoutLanguage(cue), spoken = language && read.kind !== "caption" && read.kind !== "sfx" ? { ...read, language } : read;
  return split.joined && read.kind !== "sfx" ? { ...spoken, joined: true } : spoken;
}
function parseCueWithoutLanguage(cue: string): CueRead {
  const plain = cue.trim().toUpperCase();
  if (plain === "CAPTION") return { kind: "caption", speaker: "", monologue: undefined };
  const caption = /^CAPTION\s*\((.*)\)$/i.exec(cue.trim());
  if (caption) { const read = captionCue(caption[1]); return { kind: "caption", speaker: read.speaker, monologue: read.monologue, ...(read.editorial ? { editorial: true } : {}), ...(read.spoken ? { spoken: true } : {}), ...(read.role ? { role: read.role } : {}) }; }
  // E26: a text message, a screen, or a handwritten note, its sender or writer in parentheses.
  const media = MEDIA_CUE.exec(cue.trim());
  if (media) return { kind: "caption", speaker: (media[2] ?? "").trim(), role: mediaRole(media[1]) };
  if (plain === "SFX") return { kind: "sfx", speaker: "" };
  for (const [suffix, kind] of CUE_KINDS) if (suffix.test(cue.trimEnd())) return { kind, speaker: cue.trimEnd().replace(suffix, "") };
  const extension = /\s*\(([^()]*)\)$/.exec(cue.trimEnd()), style = extension ? styleOfCue(extension[1]) : null;
  if (extension && style === "burst") { const level = burstLevelOfCue(extension[1]); return { kind: "speech", speaker: cue.trimEnd().slice(0, extension.index), style, intensity: level === 2 ? undefined : level }; }
  if (extension && style) return { kind: "speech", speaker: cue.trimEnd().slice(0, extension.index), style };
  return { kind: "speech", speaker: cue, style: undefined };
}

/** The word after a speaker's name for a line's kind or balloon style: THOUGHT, WHISPER, BURST, or none. */
function cueExtension(line: Pick<ScriptLine, "kind" | "style" | "intensity">): string {
  if (line.kind === "speech" && line.style === "burst") return BURST_LEVELS.find(item => item.level === (line.intensity ?? 2))!.cue;
  if (line.kind === "speech") return line.style ? BALLOON_STYLES.find(item => item.style === line.style)?.cue ?? "" : "";
  return line.kind.toUpperCase();
}

// A caption's cue: CAPTION, with its role and narrator in parentheses when it has them.
type CueLine = Pick<ScriptLine, "kind" | "speaker" | "style" | "monologue" | "intensity" | "language" | "editorial" | "spoken" | "role" | "joined" | "aside">;
// JOINED, last among a cue's parentheses, for a line that can be joined and is (E36).
const joinedWord = (line: Pick<ScriptLine, "kind" | "joined" | "role" | "aside">) => (line.joined && lineJoins(line) ? JOINED_CUE : "");
const captionHeading = (narrator: string, line: Pick<ScriptLine, "kind" | "monologue" | "editorial" | "spoken" | "role" | "joined" | "aside">) => {
  // E26: a text, screen or note is cued by its own word, its sender or writer in parentheses.
  if (line.role && MEDIA_ROLES.includes(line.role)) { const word = line.role === "text" ? "TEXT" : line.role === "screen" ? "SCREEN" : "NOTE"; return narrator ? `${word} (${narrator})` : word; }
  const inside = [line.editorial ? "EDITOR" : "", line.spoken ? "SPOKEN" : "", line.role === "place" ? "PLACE" : line.role === "time" ? "TIME" : "", narrator, line.monologue ? "MONOLOGUE" : "", joinedWord(line)].filter(Boolean).join(", ");
  return inside ? `CAPTION (${inside})` : "CAPTION";
};
// A speaker's parentheses: the kind or style word, then IN SPANISH.
const speakerCue = (speaker: string, line: CueLine) => {
  const inside = [cueExtension(line), line.language ? `IN ${line.language}` : "", joinedWord(line)].filter(Boolean).join(", ");
  return inside ? `${speaker} (${inside})` : speaker;
};

/** The cue for a line, as the script shows it. Reading it back with `parseCue` gives the same line. */
export function cueOf(line: CueLine): string {
  if (line.kind === "caption") return captionHeading(line.speaker.trim(), line);
  if (line.kind === "sfx") return "SFX";
  return speakerCue(line.speaker, line);
}

const ONES = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN", "ELEVEN", "TWELVE", "THIRTEEN", "FOURTEEN", "FIFTEEN", "SIXTEEN", "SEVENTEEN", "EIGHTEEN", "NINETEEN"];
const TENS = ["", "", "TWENTY", "THIRTY", "FORTY", "FIFTY", "SIXTY", "SEVENTY", "EIGHTY", "NINETY"];
/** A page number spelled out, as comic scripts head their pages: PAGE TWENTY-TWO. */
export function numberWords(n: number): string {
  if (n < 20) return ONES[n] || "ZERO";
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} HUNDRED${n % 100 ? ` ${numberWords(n % 100)}` : ""}`;
  return String(n);
}

/** How a line is headed in the script: the speaker, with the kind when it is not plain speech. */
export function lineLabel(line: ScriptLine): string {
  if (line.kind === "caption") return captionHeading(line.speaker.trim().toUpperCase(), line);
  if (line.kind === "sfx") return "SFX";
  return speakerCue(line.speaker.trim().toUpperCase() || "UNNAMED", line);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const fraction = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

/** Reads a sound effect's curve from untrusted data, or null when it is not usable. */
export function parseEffect(value: unknown): SfxEffect | null {
  if (!isRecord(value) || !Array.isArray(value.curve) || value.curve.length !== 4) return null;
  const curve = value.curve.map(point => (isRecord(point) && fraction(point.x, CURVE_MIN, CURVE_MAX) && fraction(point.y, CURVE_MIN, CURVE_MAX) ? { x: point.x, y: point.y } : null));
  if (curve.some(point => !point) || !SFX_SCALES.some(item => item.scale === value.scale) || !fraction(value.contrast, CONTRAST_MIN, CONTRAST_MAX) || typeof value.hollow !== "boolean") return null;
  return { curve: curve as SfxEffect["curve"], scale: value.scale as SfxScale, contrast: value.contrast, hollow: value.hollow };
}

/** Reads a page's script lines from untrusted data. Returns null when they are not usable. */
export function parseLines(value: unknown): ScriptLine[] | null {
  if (!Array.isArray(value)) return null;
  const lines: ScriptLine[] = [], ids = new Set<string>();
  for (const raw of value) {
    if (!isRecord(raw) || !isRecord(raw.balloon)) return null;
    const { id, panel, kind, speaker, text, balloon } = raw;
    if (typeof id !== "string" || !id || ids.has(id) || typeof panel !== "string" || !panel) return null;
    if (!LINE_KINDS.some(item => item.kind === kind) || typeof speaker !== "string" || speaker.length > SPEAKER_MAX || typeof text !== "string" || text.length > TEXT_MAX) return null;
    const b = balloon as Record<string, unknown>;
    if (!fraction(b.x, PLACEMENT_MIN, PLACEMENT_MAX) || !fraction(b.y, PLACEMENT_MIN, PLACEMENT_MAX) || !fraction(b.w, SIZE_MIN, PLACEMENT_MAX - PLACEMENT_MIN) || !fraction(b.h, SIZE_MIN, PLACEMENT_MAX - PLACEMENT_MIN)) return null;
    let tail: Tail | null = null;
    if (b.tail !== null) {
      if (!isRecord(b.tail) || !fraction(b.tail.x, PLACEMENT_MIN, PLACEMENT_MAX) || !fraction(b.tail.y, PLACEMENT_MIN, PLACEMENT_MAX)) return null;
      tail = { x: b.tail.x, y: b.tail.y };
    }
    ids.add(id);
    const line: ScriptLine = { id, panel, kind: kind as LineKind, speaker, text, balloon: { x: b.x, y: b.y, w: b.w, h: b.h, tail } };
    // A curve that cannot be read is dropped and the effect set straight, rather than losing the line.
    const effect = kind === "sfx" && raw.effect !== undefined ? parseEffect(raw.effect) : null;
    if (effect) line.effect = effect;
    // Balloon options that cannot be read, or that the line's kind cannot have, are dropped the same way.
    if (BALLOON_STYLES.some(item => item.style === raw.style)) line.style = raw.style as BalloonStyle;
    for (const option of ["squink", "joined", "flat", "monologue", "editorial", "spoken", "placeholder", "pinned", "shaped", "aside", "dropCap"] as const) if (raw[option] === true) line[option] = true;
    if (isShapeFamily(raw.shape)) line.shape = raw.shape;
    if (raw.tailInner === true) line.tailInner = true;
    if (isCaptionRole(raw.role)) line.role = raw.role;
    if (SFX_STYLE_NAMES.some(item => item.name === raw.sfxStyle)) line.sfxStyle = raw.sfxStyle as SfxStyleName;
    if (isRecord(raw.sfxEnvelope) && [raw.sfxEnvelope.left, raw.sfxEnvelope.right].every(v => typeof v === "number" && v >= ENVELOPE_LIMITS[0] && v <= ENVELOPE_LIMITS[1])) line.sfxEnvelope = { left: raw.sfxEnvelope.left as number, right: raw.sfxEnvelope.right as number };
    if (raw.sfxBreak === true) line.sfxBreak = true;
    if (typeof raw.language === "string" && LANGUAGE_WORD.test(`IN ${raw.language}`)) line.language = languageName(raw.language);
    if (TAIL_STYLES.some(item => item.tail === raw.tailStyle)) line.tailStyle = raw.tailStyle as TailStyle;
    if (raw.intensity === 1 || raw.intensity === 3) line.intensity = raw.intensity;
    if (raw.burstKind === "scalloped") line.burstKind = "scalloped";
    const ringOf = (value: unknown, range: { min: number; max: number }) => (typeof value === "number" && Number.isFinite(value) && value >= range.min && value <= range.max ? Math.round(value) : undefined);
    const inner = ringOf(raw.burstInner, BURST_INNER), outer = ringOf(raw.burstOuter, BURST_OUTER);
    if (inner !== undefined) line.burstInner = inner;
    if (outer !== undefined) line.burstOuter = outer;
    const irregular = ringOf(raw.burstIrregular, BURST_IRREGULAR);
    if (irregular) line.burstIrregular = irregular;
    const points = ringOf(raw.burstPoints, BURST_POINTS);
    if (points !== undefined && points !== BURST_POINTS.usual) line.burstPoints = points;
    const paint = raw.paint !== undefined ? parsePaint(raw.paint) : null;
    if (paint) line.paint = paint;
    // A sweep (E31) is read to its limits; one that cannot be read is Auto.
    const sweep = isRecord(raw.sweep) ? tidySweep(raw.sweep as Partial<Sweep>) : undefined;
    if (sweep) line.sweep = sweep;
    // A connector's widths (E38) are read to their limits, and dropped when the line is not joined.
    const taper = tidyTaper(raw.taper);
    if (taper) line.taper = taper;
    // A connector's extra anchors and own path (E41) are read to their limits, and dropped when the line is not joined.
    const route = tidyRoute(raw.route);
    if (route) line.route = route;
    // A tail's opening and taper (E39) are read to their limits, and dropped from a line that cannot have a tail.
    const tailWidth = tidyTailWidth(raw.tailWidth), tailTaper = tidyTailTaper(raw.tailTaper);
    if (tailWidth !== undefined) line.tailWidth = tailWidth;
    if (tailTaper !== undefined) line.tailTaper = tailTaper;
    lines.push(tidyLine(line));
  }
  return lines;
}

/** A page of the script. `page` is its story page number (A5); `chapter` is set on the page a chapter starts on. */
export type ScriptPage = { page: number; side: "left" | "right"; notes: string; panels: string[]; lines: ScriptLine[]; panelNotes?: Record<string, string>; chapter?: { number: number; title: string } };

/** A chapter's heading: CHAPTER TWO, or CHAPTER TWO: The Harbour, the title as typed. */
export const chapterHeading = (chapter: { number: number; title: string }) => `CHAPTER ${numberWords(chapter.number)}${chapter.title.trim() ? `: ${chapter.title.trim()}` : ""}`;

/** A page's heading, as the Script tab and the exports set it: PAGE SIX (LEFT, 6 PANELS). */
export const pageHeading = (page: number, side: "left" | "right", panels: number) => `PAGE ${numberWords(page)} (${side.toUpperCase()}, ${panels} PANEL${panels === 1 ? "" : "S"})`;

/** Panels with a line or a description that the page's layout no longer has, after the layout's own. */
export function scriptPanels(panels: string[], lines: ScriptLine[], panelNotes: Record<string, string> = {}): string[] {
  const orphans = [...lines.map(line => line.panel), ...Object.keys(panelNotes).filter(id => panelNotes[id].trim())].filter(panel => !panels.includes(panel));
  return [...panels, ...new Set(orphans)];
}

/** One element of a laid-out script, in reading order. `text` is exactly its line in the plain-text script. */
export type ScriptElement =
  | { kind: "title" | "chapter" | "page" | "pageNotes" | "panel" | "panelNotes" | "noCopy" | "blank"; text: string }
  | { kind: "lettering"; text: string; lead: string; number: number; label: string; words: string; line: ScriptLine };

// The whole book as a comic full script, element by element: the title, then each page's heading
// and description, then each panel with its description for the artist and its lettering,
// numbered through the page in reading order as letterers expect. A panel with nothing to letter
// says NO COPY. Lines and descriptions for a panel the layout no longer has are kept, after the
// rest. The plain-text script and the PDF are both written from this list, so they match line for line.
export function scriptElements(title: string, pages: ScriptPage[]): ScriptElement[] {
  const out: ScriptElement[] = [{ kind: "title", text: title.trim().toUpperCase() || "UNTITLED COMIC" }, { kind: "blank", text: "" }];
  const blank = () => out.push({ kind: "blank", text: "" });
  for (const page of pages) {
    if (page.chapter) { out.push({ kind: "chapter", text: chapterHeading(page.chapter) }); blank(); }
    out.push({ kind: "page", text: pageHeading(page.page, page.side, page.panels.length) });
    if (page.notes.trim()) out.push({ kind: "pageNotes", text: page.notes.trim() });
    const ordered = inPanelOrder(page.lines, page.panels);
    let number = 0;
    for (const panel of scriptPanels(page.panels, page.lines, page.panelNotes)) {
      blank();
      out.push({ kind: "panel", text: `PANEL ${panel}${page.panels.includes(panel) ? "" : " (NOT IN THIS LAYOUT)"}` });
      const description = page.panelNotes?.[panel]?.trim();
      const panelLines = ordered.filter(line => line.panel === panel);
      if (description) { out.push({ kind: "panelNotes", text: description }); blank(); }
      if (!panelLines.length) out.push({ kind: "noCopy", text: "NO COPY" });
      for (const line of panelLines) {
        const label = lineLabel(line), words = line.text.trim().replace(/\s*\n\s*/g, " "), lead = `${++number}. ${label}: `;
        out.push({ kind: "lettering", lead, number, label, words, line, text: `${lead}${words}` });
      }
    }
    blank(); blank();
  }
  while (out.length && out[out.length - 1].kind === "blank") out.pop();
  return out;
}

/** The whole book as a plain-text comic script, laid out as the Script tab shows it. */
export function scriptText(title: string, pages: ScriptPage[]): string {
  return `${scriptElements(title, pages).map(element => element.text).join("\n").trimEnd()}\n`;
}
