import type { ChatMessage } from './llm/LlmClient';
import type { AnalysisResult } from './result';
import type { ReviewInput } from './ReviewAnalyzer';

/** Builds the conversation for one review. Each LLM version has its own. */
export type PromptBuilder = (review: ReviewInput) => ChatMessage[];

/** The task and the definitions shared by every version (docs/ANALYSIS_PLAN.md, Definitions). */
const INSTRUCTIONS = `You analyze one movie review and answer with JSON only.

aspects: for each of acting, plot, directing, cinematography and music, give a sentiment and a quote.
- sentiment is positive, negative, mixed or not_mentioned.
- mixed means the same aspect gets both praise and criticism.
- not_mentioned means the aspect is absent, or named without an opinion.
- plot includes story, script, dialogue, pacing and ending. cinematography includes camera work, visuals and animation. acting includes naming an actor's performance.
- quote is a short phrase copied word for word from the review that shows the opinion. It is null when the sentiment is not_mentioned.

spoiler: isSpoiler is true when the review reveals a death, a twist, a culprit or the ending. Saying that a twist exists is not a spoiler. reason is one sentence explaining the decision.

mismatch: true when the rating is 8-10 and the text is mostly negative, or the rating is 1-3 and the text is mostly positive. Ratings 4-7 are never a mismatch.`;

const reviewMessage = ({ text, rating }: ReviewInput): ChatMessage => ({
  role: 'user',
  content: `Rating: ${rating}/10\n\nReview:\n${text}`,
});

/** Version B: instructions, then the review. No examples. */
export const basicPrompt: PromptBuilder = (review) => [{ role: 'system', content: INSTRUCTIONS }, reviewMessage(review)];

const none = { sentiment: 'not_mentioned', quote: null } as const;
const noAspects = { acting: none, plot: none, directing: none, cinematography: none, music: none };

/**
 * Written for version C, not taken from the eval dataset. Each targets a mistake B made on the dev split:
 * mismatch at a middle rating, opinions on aspects the review never names, a twist that is only mentioned,
 * and a shot described as directing.
 */
export const FEW_SHOT_EXAMPLES: { review: ReviewInput; answer: AnalysisResult }[] = [
  {
    // A middle rating is never a mismatch, whatever the tone.
    review: { rating: 6, text: 'The heist plan is clever and the banter is quick, though the middle hour sags.' },
    answer: {
      aspects: {
        ...noAspects,
        plot: { sentiment: 'mixed', quote: 'The heist plan is clever and the banter is quick, though the middle hour sags' },
      },
      spoiler: { isSpoiler: false, reason: 'It describes the plan in general without revealing how it ends.' },
      mismatch: false,
    },
  },
  {
    // A low rating with a negative text agrees; sarcasm about the film names no aspect.
    review: { rating: 2, text: 'Oh wonderful, a sequel nobody asked for. I checked my phone more than the screen.' },
    answer: {
      aspects: noAspects,
      spoiler: { isSpoiler: false, reason: 'It reveals nothing about the story.' },
      mismatch: false,
    },
  },
  {
    // A high rating with a negative text is a mismatch.
    review: {
      rating: 9,
      text: 'Two hours of shouting and explosions, and I was bored the whole time. The soundtrack is just noise.',
    },
    answer: {
      aspects: { ...noAspects, music: { sentiment: 'negative', quote: 'The soundtrack is just noise' } },
      spoiler: { isSpoiler: false, reason: 'It reveals nothing about the story.' },
      mismatch: true,
    },
  },
  {
    // Saying a twist exists is not a spoiler; framing and lighting are cinematography, not directing.
    review: {
      rating: 8,
      text: 'There is a reveal in the last ten minutes that I will not spoil. Every frame is lit like an old painting, and the cast sells every quiet moment.',
    },
    answer: {
      aspects: {
        ...noAspects,
        acting: { sentiment: 'positive', quote: 'the cast sells every quiet moment' },
        cinematography: { sentiment: 'positive', quote: 'Every frame is lit like an old painting' },
      },
      spoiler: { isSpoiler: false, reason: 'It says a reveal exists but not what it is.' },
      mismatch: false,
    },
  },
  {
    // Revealing who someone really is is a spoiler; the script and the ending are plot. Low rating, positive text.
    review: {
      rating: 2,
      text: "I loved the script, and the ending where the captain turns out to be the stowaway's father floored me.",
    },
    answer: {
      aspects: { ...noAspects, plot: { sentiment: 'positive', quote: 'I loved the script' } },
      spoiler: { isSpoiler: true, reason: "It reveals that the captain is the stowaway's father." },
      mismatch: true,
    },
  },
];

/** Version C: B's prompt with worked examples as earlier turns of the conversation. */
export const improvedPrompt: PromptBuilder = (review) => {
  const [system, question] = basicPrompt(review);
  const examples = FEW_SHOT_EXAMPLES.flatMap(({ review: example, answer }): ChatMessage[] => [
    reviewMessage(example),
    { role: 'assistant', content: JSON.stringify(answer) },
  ]);
  return [system, ...examples, question];
};
