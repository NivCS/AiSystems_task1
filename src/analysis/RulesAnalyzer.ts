import type { AnalysisResult, Aspect } from './result';
import type { ReviewAnalyzer, ReviewInput } from './ReviewAnalyzer';

const words = (list: string): Set<string> => new Set(list.trim().split(/\s+/));

const ASPECT_WORDS: Record<Aspect, Set<string>> = {
  acting: words('acting acted actor actors actress actresses cast casting performance performances performed portrayal portrays'),
  plot: words(
    'plot plots story storyline storytelling script screenplay writing narrative premise dialogue dialogues pacing ending twist twists',
  ),
  directing: words('directing directed direction director directors filmmaking'),
  cinematography: words(
    'cinematography camera camerawork visuals visual visually shot shots lighting photography imagery animation framing',
  ),
  music: words('music musical score soundtrack song songs melody melodies theme'),
};

const POSITIVE = words(`
  amazing astonishing awesome beautiful beautifully best breathtaking brilliant brilliantly captivating charming clever
  compelling convincing delightful enjoyable enjoyed excellent exceptional fantastic fascinating flawless fresh fun funny
  good gorgeous great gripping impressive incredible inspired love loved lovely magnificent masterful masterpiece
  memorable moving outstanding perfect perfectly powerful remarkable sharp smart solid strong stunning stylish superb
  terrific thrilling touching unforgettable well wonderful wonderfully`);

const NEGATIVE = words(`
  amateurish annoying awful bad badly bland boring cheap cheesy clumsy confusing disappointed disappointing disappointment
  dreadful dull fake flat forced forgettable generic hate hated horrible lame lazy lifeless mediocre mess messy nonsense
  pathetic pointless poor poorly predictable ridiculous shallow slow stupid terrible thin tedious ugly unbearable
  unconvincing uninspired unwatchable wasted waste weak wooden worse worst`);

const NEGATORS = words('no not never without hardly barely neither nor cannot');
const NEGATION_REACH = 3;

/** Phrases that usually come with a plot event. The first group is quoted in the reason. */
const SPOILER_PATTERNS = [
  /\b((?:he|she|they|who|hero|heroine|villain|character|protagonist|father|mother|wife|husband|son|daughter|friend) (?:\w+ )?(?:dies|die|died|gets killed|is killed|was killed))\b/i,
  /\b(turns out (?:that|to be|he|she|they|the|it)\b)/i,
  /\b((?:is|was|were|are) (?:actually |really |secretly )?(?:dead|the killer|the murderer|the villain|the traitor)(?: all along)?)\b/i,
  /\b(all along)\b/i,
  /\b(it was all a dream)\b/i,
  /(?<!\b(?:no|without|any|zero) )\b(spoilers?(?: alert)?)\b(?!-free| free)/i,
];

/** Rating limits for a mismatch (docs/ANALYSIS_PLAN.md, Definitions). */
const HIGH_RATING = 8;
const LOW_RATING = 3;

interface Span {
  start: number;
  end: number;
}
interface Score {
  positive: number;
  negative: number;
}

/** Splits part of the text on a separator, keeping offsets and dropping the surrounding whitespace. */
function split(text: string, { start, end }: Span, separator: RegExp): Span[] {
  const part = text.slice(start, end);
  const spans: Span[] = [];
  let from = 0;
  const add = (to: number) => {
    const piece = part.slice(from, to);
    const trimmed = piece.trim();
    if (!trimmed) return;
    const pieceStart = start + from + piece.indexOf(trimmed);
    spans.push({ start: pieceStart, end: pieceStart + trimmed.length });
  };
  for (const match of part.matchAll(separator)) {
    add(match.index);
    from = match.index + match[0].length;
  }
  add(part.length);
  return spans;
}

const SENTENCE_END = /[.!?\n]+/g;
const CLAUSE_END = /[,;:]+|\s[-–—]+\s|\b(?:but|however|although|though|while|yet|despite)\b/gi;

const tokenize = (text: string): string[] => text.toLowerCase().match(/[\p{L}']+/gu) ?? [];
const isNegator = (word: string): boolean => NEGATORS.has(word) || word.endsWith("n't");

/** Counts opinion words; a negator shortly before one flips it ("not good", "isn't bad"). */
function score(text: string): Score {
  const tokens = tokenize(text);
  const total = { positive: 0, negative: 0 };
  tokens.forEach((word, i) => {
    const isPositive = POSITIVE.has(word);
    if (!isPositive && !NEGATIVE.has(word)) return;
    const negated = tokens.slice(Math.max(0, i - NEGATION_REACH), i).some(isNegator);
    total[isPositive !== negated ? 'positive' : 'negative'] += 1;
  });
  return total;
}

const hasOpinion = ({ positive, negative }: Score): boolean => positive + negative > 0;

function analyzeAspect(text: string, aspect: Aspect): AnalysisResult['aspects'][Aspect] {
  const evidence: (Span & Score)[] = [];
  for (const sentence of split(text, { start: 0, end: text.length }, SENTENCE_END)) {
    for (const clause of split(text, sentence, CLAUSE_END)) {
      if (!tokenize(text.slice(clause.start, clause.end)).some((word) => ASPECT_WORDS[aspect].has(word))) continue;
      // "The plot, as always, was great": when the clause has no opinion, use the whole sentence.
      const found = [clause, sentence]
        .map((span) => ({ ...span, ...score(text.slice(span.start, span.end)) }))
        .find(hasOpinion);
      if (found) evidence.push(found);
    }
  }
  if (evidence.length === 0) return { sentiment: 'not_mentioned', quote: null };

  const positive = evidence.some((e) => e.positive > 0);
  const negative = evidence.some((e) => e.negative > 0);
  if (positive && negative) {
    // One quote has to show both sides, so it runs from the first piece of evidence to the last.
    const start = Math.min(...evidence.map((e) => e.start));
    const end = Math.max(...evidence.map((e) => e.end));
    return { sentiment: 'mixed', quote: text.slice(start, end) };
  }
  return {
    sentiment: positive ? 'positive' : 'negative',
    quote: text.slice(evidence[0].start, evidence[0].end),
  };
}

function analyzeSpoiler(text: string): AnalysisResult['spoiler'] {
  for (const pattern of SPOILER_PATTERNS) {
    const phrase = pattern.exec(text)?.[1];
    if (phrase) {
      return { isSpoiler: true, reason: `The review says "${phrase}", which usually reveals a plot detail.` };
    }
  }
  return { isSpoiler: false, reason: 'No phrase that usually reveals a plot detail was found.' };
}

function isMismatch(text: string, rating: number): boolean {
  const { positive, negative } = score(text);
  return (rating >= HIGH_RATING && negative > positive) || (rating <= LOW_RATING && positive > negative);
}

/** Version A: keywords and rules, no model. The baseline the LLM versions are compared with. */
export class RulesAnalyzer implements ReviewAnalyzer {
  async analyze({ text: original, rating }: ReviewInput): Promise<AnalysisResult> {
    const text = original.replace(/[‘’]/g, "'"); // same length, so quotes stay aligned with the review
    return {
      aspects: {
        acting: analyzeAspect(text, 'acting'),
        plot: analyzeAspect(text, 'plot'),
        directing: analyzeAspect(text, 'directing'),
        cinematography: analyzeAspect(text, 'cinematography'),
        music: analyzeAspect(text, 'music'),
      },
      spoiler: analyzeSpoiler(text),
      mismatch: isMismatch(text, rating),
    };
  }
}
