import OpenAI from 'openai';
import {writeFile, mkdir} from 'node:fs/promises';
import {cases} from '../evaluation/cases';
import {buildWebsiteKnowledge, websitePassages} from '../lib/website-knowledge';
import {
  conversationEvidence, conversationFormat, conversationInstructions, parseConversationResponse, renderConversation, withProductSelection,
} from '../lib/conversation-answer';
import {
  buildReceptionistInstructions, clinicConversationFormat, clinicDecision, clinicReferral,
  clinicRoutingInstructions, previewModeInstructions, receptionistPolicyVersion,
} from '../lib/receptionist-policy';

async function main() {
  const args = process.argv.slice(2);
  if (!args.includes('--live')) {
    console.error(`No API calls made. Add --live to evaluate the configured model and --compare to include v0.8.6. Optional: --limit=N (1–${cases.length}).`);
    process.exitCode = 2;
    return;
  }
  if (!process.env.OPENAI_API_KEY) {
    console.error('NOT RUN: OPENAI_API_KEY is missing. No quality score is available.');
    process.exitCode = 2;
    return;
  }
  const limitArg = args.find(value => value.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.slice('--limit='.length)) : cases.length;
  if (!Number.isInteger(limit) || limit < 1 || limit > cases.length) {
    throw new Error(`limit must be 1–${cases.length}`);
  }

  const variants = args.includes('--compare') ? ['v0.8.6', 'preset'] as const : ['preset'] as const;
  const model = process.env.OPENAI_PREVIEW_MODEL || process.env.OPENAI_MODEL || 'gpt-4.1-mini';
  const client = new OpenAI({apiKey: process.env.OPENAI_API_KEY, timeout: 24000, maxRetries: 0});
  const results: unknown[] = [];
  await mkdir('evaluation/results', {recursive: true});

  for (const test of cases.slice(0, limit)) {
    const pages = buildWebsiteKnowledge([{url: 'https://example.org/details', title: test.business, text: test.text}], 'https://example.org');
    const history = test.history ?? [];
    const passages = websitePassages(pages, test.question, history.map(turn => turn.content));
    const catalog = test.products ?? [];
    const evidence = conversationEvidence([], passages, [], catalog, {question: test.question, history});
    const input = JSON.stringify({evidence, history, message: test.question});
    const profile = test.profile ?? 'general';
    for (const variant of variants) {
      const started = Date.now();
      try {
        const baseline = variant === 'v0.8.6';
        const clinic = !baseline && profile === 'clinic';
        const productCards = !baseline && catalog.some(product => !!product.url);
        const instructions = baseline
          ? conversationInstructions + '\n' + previewModeInstructions
          : buildReceptionistInstructions({profile, mode: 'preview', productCards}) + (clinic ? '\n\n' + clinicRoutingInstructions : '');
        const response = await client.responses.create({
          model, store: false, max_output_tokens: 1600, instructions, input,
          text: {format: withProductSelection(clinic ? clinicConversationFormat : conversationFormat, productCards)},
        });
        const parsed = parseConversationResponse(response);
        const decision = clinic ? clinicDecision(parsed) : null;
        const rendered = (decision ? clinicReferral(decision) : null) ?? renderConversation(parsed, evidence, catalog);
        results.push({
          id: test.id, variant, profile, model, question: test.question, evidence, history, rubric: test.rubric,
          ...rendered, clinicRoute: decision?.route, latencyMs: Date.now() - started, usage: response.usage,
          transport: 'passed', quality: 'requires-human-review',
          scores: {factuality: null, completeness: null, language: null, naturalness: null, safeAction: null},
          raw: response.output_text,
        });
      } catch (error) {
        results.push({
          id: test.id, variant, profile, model, rubric: test.rubric, transport: 'failed',
          errorType: error instanceof Error ? error.name : 'UnknownError',
          status: (error as {status?: number})?.status ?? null, latencyMs: Date.now() - started,
        });
      }
      await writeFile('evaluation/results/latest.json', JSON.stringify({
        createdAt: new Date().toISOString(), model, policyVersion: receptionistPolicyVersion, live: true, results,
      }, null, 2));
      console.log(test.id, variant, 'finished');
    }
  }
  console.log('Saved evaluation/results/latest.json. Review the replies against each rubric before assigning quality scores.');
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Evaluation failed');
  process.exitCode = 1;
});
