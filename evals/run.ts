/**
 * Scores one analyzer version on the labeled reviews. Doesn't use the database.
 * Usage: npm run eval -- --version=A|B [--split=dev|test]. B needs Ollama running (OLLAMA_* in .env).
 */
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createAnalyzer, type AnalyzerName } from '../src/analysis';
import { ASPECTS, checkAnalysis, InvalidAnalysisError } from '../src/analysis/result';
import type { ReviewAnalyzer } from '../src/analysis/ReviewAnalyzer';
import { loadDataset, type EvalItem } from './dataset';
import { computeMetrics, type EvalRow } from './metrics';

const VERSIONS: Record<string, AnalyzerName> = { A: 'rules', B: 'basic' };

async function evaluate(analyzer: ReviewAnalyzer, item: EvalItem): Promise<EvalRow & { error?: string }> {
  const { expected, text, rating } = item;
  const start = performance.now();
  const elapsed = () => performance.now() - start;
  try {
    const result = checkAnalysis(await analyzer.analyze({ text, rating }), text);
    return { expected, result, latencyMs: elapsed() };
  } catch (err) {
    const failure = err instanceof InvalidAnalysisError ? err.reason : 'unavailable';
    return { expected, result: null, failure, error: String(err), latencyMs: elapsed() };
  }
}

function mistakes({ expected, result, failure }: EvalRow): string[] {
  if (!result) return [`failed (${failure})`];
  const compare = (name: string, want: unknown, got: unknown) =>
    want === got ? [] : [`${name}: expected ${want}, got ${got}`];
  return [
    ...ASPECTS.flatMap((a) => compare(a, expected.aspects[a] ?? 'not_mentioned', result.aspects[a].sentiment)),
    ...compare('spoiler', expected.spoiler, result.spoiler.isSpoiler),
    ...compare('mismatch', expected.mismatch, result.mismatch),
  ];
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { version: { type: 'string' }, split: { type: 'string', default: 'test' } },
  });
  const version = values.version?.toUpperCase() ?? '';
  const name = VERSIONS[version];
  const { split } = values;
  if (!name || (split !== 'dev' && split !== 'test')) {
    throw new Error(`Usage: npm run eval -- --version=${Object.keys(VERSIONS).join('|')} [--split=dev|test]`);
  }

  const analyzer = createAnalyzer(name);
  const items = loadDataset().filter((item) => item.split === split);
  const rows = [];
  for (const item of items) {
    const row = await evaluate(analyzer, item);
    rows.push({ id: item.id, mistakes: mistakes(row), ...row });
    if (rows.at(-1)!.mistakes.length > 0) console.log(`${item.id}  ${rows.at(-1)!.mistakes.join('; ')}`);
  }

  const metrics = computeMetrics(rows);
  console.log(`\nVersion ${version} (${name}), ${split} split`);
  console.log(JSON.stringify(metrics, null, 2));

  const dir = path.join(__dirname, 'results');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${version}-${split}.json`);
  writeFileSync(file, `${JSON.stringify({ version, analyzer: name, split, metrics, rows }, null, 2)}\n`);
  console.log(`Saved ${path.relative(process.cwd(), file)}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
