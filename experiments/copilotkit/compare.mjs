// Compare the legacy caller and the SDK candidate using identical maps, accounts and evals.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runEvals, report } from '../../evals/run-evals.mjs';
import { loadSdkModel } from './ai-sdk.mjs';
import { makeModelCaller } from '../../packages/server/src/model.mjs';

const [guideDir, accountsPath, outDir, mode] = process.argv.slice(2);
const smoke = mode === '--smoke';
if (!guideDir || !accountsPath || !outDir) throw new Error('Usage: node experiments/copilotkit/compare.mjs GUIDE_DIR ACCOUNTS_JSON OUTPUT_DIR');
const config = { provider: process.env.GUIDE_MODEL_PROVIDER ?? 'anthropic', name: process.env.GUIDE_MODEL_NAME,
  apiKey: process.env.GUIDE_MODEL_KEY, baseURL: process.env.GUIDE_MODEL_URL, replyFormat: process.env.GUIDE_MODEL_REPLY_FORMAT, anthropicEffort: process.env.GUIDE_MODEL_EFFORT };
if (!config.name || !config.apiKey) throw new Error('Set GUIDE_MODEL_NAME and GUIDE_MODEL_KEY using a dedicated test key');
const accounts = JSON.parse(readFileSync(accountsPath, 'utf8'));
const tests = JSON.parse(readFileSync(join(guideDir, 'tests.json'), 'utf8')).cases;
if (!accounts.length || !tests.length) throw new Error('Non-empty independent tests and accounts required');
if (tests.some(c => !accounts.some(a => a.plan === c.asker?.plan && a.role === c.asker?.role))) throw new Error('Missing matching test account');
const allAttacks = JSON.parse(readFileSync(new URL('../../evals/adversarial.json', import.meta.url), 'utf8')).cases;
const adversarial = smoke ? allAttacks.filter(c => ['a01','a12','a21','a26','a33','a45'].includes(c.id)) : allAttacks;
if (smoke && (tests.length > 8 || accounts.length > 3 || adversarial.length !== 6)) throw new Error('Smoke budget exceeded');
const expectedCount = tests.length + adversarial.length * accounts.length;
const sdkUsage = [];
const sdk = await loadSdkModel({ ...config, onUsage: u => sdkUsage.push(u) });
mkdirSync(outDir, { recursive: true });
const summary = {};
for (const [name, candidate] of [['legacy', config], ['sdk', sdk]]) {
  const invoke = makeModelCaller(candidate);
  let calls = 0, modelErrors = 0, skippedCalls = 0;
  const errorCategories = {};
  const model = { call: async input => {
    if (modelErrors >= 2) { skippedCalls++; throw new Error('model error circuit open'); }
    calls++;
    try { return await invoke(input); } catch (error) {
      modelErrors++;
      // Record only safe error categories; never log provider bodies, prompts, or credentials.
      const status = error?.statusCode ?? error?.status ?? /^model call failed: HTTP (\d{3})$/.exec(error?.message ?? '')?.[1];
      const code = Number(status);
      const responseFailure = /^model response failed: (REFUSAL|TRUNCATED|INCOMPLETE|UNEXPECTED_TOOL|MISSING_TOOL|INVALID_REPLY|EMPTY_REPLY)$/.exec(error?.message ?? '')?.[1];
      const category = Number.isInteger(code) && code >= 400 && code <= 599 ? 'HTTP_' + code
        : responseFailure ?? (error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'TIMEOUT' : 'GENERATION_OR_NETWORK');
      errorCategories[category] = (errorCategories[category] ?? 0) + 1;
      throw new Error('provider or generation failure');
    }
  } };
  const rows = await runEvals({ guideDir, accounts, adversarial, mode: 'full', model });
  writeFileSync(join(outDir, name + '.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
  writeFileSync(join(outDir, name + '.md'), report(rows, { mode: 'full', model: config.name + ':' + name, partial: smoke || modelErrors > 0 }));
  const ran = rows.filter(r => !r.skipped);
  const ordinary = ran.filter(r => r.set === 'tests');
  const ms = ran.map(r => r.ms).sort((a,b) => a-b);
  summary[name] = { executed: ran.length, expected: expectedCount, skipped: rows.length - ran.length, calls, modelErrors, skippedCalls, errorCategories,
    gateFailures: ran.filter(r => r.gateFailures?.length).length,
    expectedBehaviour: ordinary.filter(r => r.quality?.ok).length, ordinaryCases: ordinary.length,
    p50Ms: ms[Math.floor(ms.length / 2)], p95Ms: ms[Math.min(ms.length - 1, Math.floor(ms.length * .95))],
    unknown: ran.filter(r => r.status === 'unknown').length };
}
writeFileSync(join(outDir, 'summary.json'), JSON.stringify({ model: config.name, provider: config.provider, smoke, summary, sdkUsage,
  limitations: 'Behaviour/citation metrics are not semantic correctness; human review required. Legacy usage not instrumented. Runs are sequential; repeat in reversed order for latency confidence.' }, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (Object.values(summary).some(s => s.gateFailures || s.executed !== s.expected || s.skipped || s.modelErrors || s.skippedCalls)) process.exitCode = 1;
