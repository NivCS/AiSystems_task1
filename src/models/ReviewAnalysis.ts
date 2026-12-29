import { model, Schema, Types } from 'mongoose';
import { ASPECTS, SENTIMENTS, type AnalysisResult } from '../analysis/result';

export const ANALYSIS_STATUSES = ['pending', 'done', 'failed'] as const;
export type AnalysisStatus = (typeof ANALYSIS_STATUSES)[number];

/**
 * Automatic analysis of one review (ADR-0004). `_id` is the review's `_id`.
 * Only AnalysisService writes this collection. The result fields exist only when `status` is `done`.
 */
export interface IReviewAnalysis extends Partial<AnalysisResult> {
  _id: Types.ObjectId;
  movie: Types.ObjectId;
  status: AnalysisStatus;
  /** The ANALYZER that ran. */
  version: string;
  /** Changes on every save of the review, so an outdated job can't write its result. */
  jobId: Types.ObjectId;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

const aspectSchema = new Schema(
  { sentiment: { type: String, enum: SENTIMENTS, required: true }, quote: { type: String, default: null } },
  { _id: false },
);
const aspectsSchema = new Schema(
  Object.fromEntries(ASPECTS.map((aspect) => [aspect, { type: aspectSchema, required: true }])),
  { _id: false },
);
const spoilerSchema = new Schema(
  { isSpoiler: { type: Boolean, required: true }, reason: { type: String, required: true } },
  { _id: false },
);

const reviewAnalysisSchema = new Schema<IReviewAnalysis>(
  {
    // Declared explicitly so Mongoose never generates one: it must be the review's id.
    _id: { type: Schema.Types.ObjectId, ref: 'Review', required: true },
    movie: { type: Schema.Types.ObjectId, ref: 'Movie', required: true },
    status: { type: String, enum: ANALYSIS_STATUSES, required: true },
    version: { type: String, required: true },
    jobId: { type: Schema.Types.ObjectId, required: true },
    aspects: { type: aspectsSchema },
    spoiler: { type: spoilerSchema },
    mismatch: { type: Boolean },
    error: { type: String },
  },
  { timestamps: true, collection: 'reviewanalyses', versionKey: false },
);

// Aspect summary of a movie, and deleting a movie's analyses.
reviewAnalysisSchema.index({ movie: 1, status: 1 });

export const ReviewAnalysis = model<IReviewAnalysis>('ReviewAnalysis', reviewAnalysisSchema);
