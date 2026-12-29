export interface ReviewInput {
  text: string;
  rating: number;
}

/** One way of analyzing a review. Callers must pass the answer through `checkAnalysis`. */
export interface ReviewAnalyzer {
  analyze(review: ReviewInput): Promise<unknown>;
}
