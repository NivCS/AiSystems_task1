import { Types } from 'mongoose';
import { createAnalyzer, type AnalyzerName } from '../analysis';
import { ASPECTS, checkAnalysis, OPINIONS, type AnalysisResult, type Aspect } from '../analysis/result';
import { getEnv } from '../config/env';
import { Review, ReviewAnalysis, type AnalysisStatus, type IReviewAnalysis } from '../models';

/** The only writer of `reviewanalyses` (ADR-0004). */

/** What the API shows. Result fields are present only when `status` is `done`. */
export interface AnalysisView extends Partial<AnalysisResult> {
  status: AnalysisStatus;
  version: string;
}

type OpinionCounts = Record<(typeof OPINIONS)[number], number>;
export interface AspectSummary {
  analyzedReviews: number;
  aspects: Record<Aspect, OpinionCounts>;
}

// One job at a time: a local model on a small machine can't serve several calls at once.
let queue: Promise<void> = Promise.resolve();

/** Resolves when no job is left, including jobs added while waiting. Used by tests. */
export async function idle(): Promise<void> {
  let last;
  do {
    last = queue;
    await last;
  } while (last !== queue);
}

const logFailure = (reviewId: Types.ObjectId, err: unknown): void =>
  console.error(`Analysis of review ${reviewId} failed:`, err instanceof Error ? err.message : err);

/**
 * Marks the review's analysis as pending and queues the work. Call after every review save.
 * Never throws, because the review is already saved; returns null if even `pending` couldn't be stored.
 */
export async function schedule(reviewId: Types.ObjectId, movie: Types.ObjectId): Promise<AnalysisView | null> {
  try {
    const version = getEnv().ANALYZER;
    const jobId = new Types.ObjectId();
    // Replacing the document also drops the result of the previous text.
    await ReviewAnalysis.replaceOne({ _id: reviewId }, { movie, status: 'pending', version, jobId }, { upsert: true });
    queue = queue.then(() => run(reviewId, jobId, version));
    return { status: 'pending', version };
  } catch (err) {
    logFailure(reviewId, err);
    return null;
  }
}

/** Never rejects, so one failed job can't stop the queue. */
async function run(reviewId: Types.ObjectId, jobId: Types.ObjectId, version: AnalyzerName): Promise<void> {
  // Matches nothing once the review was edited (new jobId) or deleted.
  const current = { _id: reviewId, jobId };
  try {
    if (!(await ReviewAnalysis.exists(current))) return;
    // Read only now, so the latest job always sees the latest text.
    const review = await Review.findById(reviewId).lean();
    if (!review) {
      await ReviewAnalysis.deleteOne(current);
      return;
    }
    const { text, rating } = review;
    const result = checkAnalysis(await createAnalyzer(version).analyze({ text, rating }), text);
    await ReviewAnalysis.updateOne(current, { $set: { ...result, status: 'done' } });
  } catch (err) {
    logFailure(reviewId, err);
    const error = err instanceof Error ? err.message : String(err);
    await ReviewAnalysis.updateOne(current, { $set: { status: 'failed', error } }).catch((e: unknown) =>
      logFailure(reviewId, e),
    );
  }
}

const toView = ({ status, version, aspects, spoiler, mismatch }: IReviewAnalysis): AnalysisView =>
  status === 'done' ? { status, version, aspects, spoiler, mismatch } : { status, version };

/** Looks up many reviews at once; the reader returns null for a review that was never analyzed. */
export async function getViewsFor(
  reviewIds: Types.ObjectId[],
): Promise<(reviewId: Types.ObjectId) => AnalysisView | null> {
  const docs = await ReviewAnalysis.find({ _id: { $in: reviewIds } }).lean<IReviewAnalysis[]>();
  const byId = new Map(docs.map((doc) => [String(doc._id), toView(doc)]));
  return (reviewId) => byId.get(String(reviewId)) ?? null;
}

/** Counts the opinions on each aspect for many movies at once. */
export async function getSummariesFor(
  movieIds: Types.ObjectId[],
): Promise<(movieId: Types.ObjectId) => AspectSummary> {
  const key = (aspect: Aspect, opinion: string) => `${aspect}_${opinion}`;
  const counters = Object.fromEntries(
    ASPECTS.flatMap((aspect) =>
      OPINIONS.map((opinion) => [
        key(aspect, opinion),
        { $sum: { $cond: [{ $eq: [`$aspects.${aspect}.sentiment`, opinion] }, 1, 0] } },
      ]),
    ),
  );
  const rows = await ReviewAnalysis.aggregate<Record<string, number> & { _id: Types.ObjectId }>([
    { $match: { movie: { $in: movieIds }, status: 'done' } },
    { $group: { _id: '$movie', analyzedReviews: { $sum: 1 }, ...counters } },
  ]);
  const byId = new Map(rows.map((row) => [String(row._id), row]));

  return (movieId) => {
    const row = byId.get(String(movieId));
    const countsFor = (aspect: Aspect) =>
      Object.fromEntries(OPINIONS.map((opinion) => [opinion, row?.[key(aspect, opinion)] ?? 0]));
    return {
      analyzedReviews: row?.analyzedReviews ?? 0,
      aspects: Object.fromEntries(ASPECTS.map((a) => [a, countsFor(a)])) as AspectSummary['aspects'],
    };
  };
}

export async function removeForReviews(reviewIds: Types.ObjectId[]): Promise<void> {
  await ReviewAnalysis.deleteMany({ _id: { $in: reviewIds } });
}

export async function removeForMovie(movie: Types.ObjectId): Promise<void> {
  await ReviewAnalysis.deleteMany({ movie });
}
