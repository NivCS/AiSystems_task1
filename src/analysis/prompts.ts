import type { ChatMessage } from './llm/LlmClient';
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

/** Version B: instructions, then the review. No examples. */
export const basicPrompt: PromptBuilder = ({ text, rating }) => [
  { role: 'system', content: INSTRUCTIONS },
  { role: 'user', content: `Rating: ${rating}/10\n\nReview:\n${text}` },
];
