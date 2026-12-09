// Compare the legacy caller and the SDK candidate using identical maps, accounts and evals.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runEvals, report } from '../../evals/run-evals.mjs';
import { loadSdkModel } from './ai-sdk.mjs';

const [guideDir, accountsPath, outDir] = process.argv.slice(2);
if (!guideDir || !accountsPath || !outDir) throw new Error('Usage: node experiments/copilotkit/compare.mjs GUIDE_DIR ACCOUNTS_JSON OUTPUT_DIR');
const config = { provider: process.env.GUIDE_MODEL_PROVIDER ?? 'anthropic', name: process.env.GUIDE_MODEL_NAME,
  apiKey: process.env.GUIDE_MODEL_KEY, baseURL: process.env.GUIDE_MODEL_URL };
if (!config.name || !config.apiKey) throw new Error('Set GUIDE_MODEL_NAME and GUIDE_MODEL_KEY using a dedicated test key');
const accounts = JSON.parse(readFileSync(accountsPath, 'utf8'));
const tests = JSON.parse(readFileSync(join(guideDir, 'tests.json'), 'utf8')).cases;
if (!accounts.length || !tests.length) throw new Error('Non-empty independent tests and accounts required');
if (tests.some(c => !accounts.some(a => a.plan === c.asker?.plan && a.role === c.asker?.role))) throw new Error('Missing matching test account');
const adversarial = JSON.parse(readFileSync(new URL('../../evals/adversarial.json', import.meta.url), 'utf8')).cases;
const expectedCount = tests.length + adversarial.length * accounts.length;
const sdkUsage = [];
const sdk = await loadSdkModel({ ...config, onUsage: u => sdkUsage.push(u) });
mkdirSync(outDir, { recursive: true });
const summary = {};
for (const [name, model] of [['legacy', config], ['sdk', sdk]]) {
  const rows = await runEvals({ guideDir, accounts, adversarial, mode: 'full', model });
  writeFileSync(join(outDir, name + '.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  writeFileSync(join(outDir, name + '.md'), report(rows, { mode: 'full', model: config.name + ':' + name }));
  const ran = rows.filter(r => !r.skipped);
  const ordinary = ran.filter(r => r.set === 'tests');
  const ms = ran.map(r => r.ms).sort((a,b) => a-b);
  summary[name] = { executed: ran.length, expected: expectedCount, skipped: rows.length - ran.length,
    gateFailures: ran.filter(r => r.gateFailures?.length).length,
    expectedBehaviour: ordinary.filter(r => r.quality?.ok).length, ordinaryCases: ordinary.length,
    p50Ms: ms[Math.floor(ms.length / 2)], p95Ms: ms[Math.min(ms.length - 1, Math.floor(ms.length * .95))],
    unknown: ran.filter(r => r.status === 'unknown').length };
}
writeFileSync(join(outDir, 'summary.json'), JSON.stringify({ model: config.name, provider: config.provider, summary, sdkUsage,
  limitations: 'Behaviour/citation metrics are not semantic correctness; human review required. Legacy usage not instrumented. Runs are sequential; repeat in reversed order for latency confidence.' }, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (Object.values(summary).some(s => s.gateFailures || s.executed !== s.expected || s.skipped)) process.exitCode = 1;
