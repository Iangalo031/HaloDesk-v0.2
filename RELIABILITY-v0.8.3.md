# HaloDesk v0.8.3 — conversation engine refactor

Status: implementation and automated checks completed; real-model quality acceptance is pending. This package is a release candidate, not proof of production reliability. No deployment, database migration or model change was performed.

## What the audit found

The preview asked a model to classify topics, select IDs and quote text, then replaced much of its response with independent server templates. Owner chat also selected facts or displayed exact quotes. This could hide useful contacts, repeat missing-information messages, discard parts of compound questions, and prevent natural translation. Several old tests asserted those templates, so they were not evidence of conversational intelligence.

Website knowledge also removed header/footer information and reduced larger approved snapshots with lexical matching. That could lose business contacts and miss English source details for a Tagalog question.

## Implemented

- One natural-answer contract and shared instructions for preview and live chat. Model-generated wording is retained. Every supported part references approved evidence. Questions can have supported and unknown parts independently.
- Removed `preview-reply.ts`, `preview-business.ts`, `preview-shopping.ts`, their topic/intent assembly, old quote-only renderer and canned fact fallback. Product extraction, variant evidence and review remain. Conversation history replaces separate keyword-based shopping state.
- Preview sends reviewed facts, complete reviewed products/variants, verified business profile and bounded website passages. Live chat uses configured facts and the latest published website knowledge. Owner configured facts take priority over snapshots.
- Header/footer contact text is retained. Up to 48,000 characters of approved website knowledge can be passed without lexical ranking. Long individual source pages preserve a head and tail with an explicit omission marker. This is bounded scanning, not a crawl of every page on the internet.
- Actual availability results become tool evidence so live answers can combine price and schedule naturally. Booking writes still require the existing signed confirmation and database availability checks. Preview has no calendar or booking actions.
- Code checks schema, reference existence, known URLs, contacts and numeric provenance. It does NOT prove semantic entailment or eliminate hallucinations. Equivalent money/phone punctuation is accepted. Unsupported responses fail visibly instead of silently becoming a stock answer.
- Optional `HALODESK_AI_TRACE=true` logs model, evidence size, token usage, reply length and trace ID for completed responses. It does not log prompts or customer/source text. Evaluation exports include synthetic evidence, model outputs and rubrics for deeper review.

## Verified locally

- 40 Node security/regression checks passed.
- 129 integration/unit checks passed, including ephemeral PostgreSQL review/tenant gates, limits, real booking confirmation flow, controlled HTTP extraction, source provenance and natural reply transport.
- Production build passed after the final source changes.
- Evaluation runner starts correctly and exits with NOT RUN when no API key is configured. No real OpenAI quality evaluation was run here.
- Tests involving model responses use mocks. They show that the app preserves supplied natural answers and rejects malformed references; they do not show the model reliably produces good answers.

## Run the real-model comparison

From this project root, using an existing local `.env.local` containing your API key (never upload that file):

```bash
node --env-file=.env.local --import tsx scripts/evaluate-conversations.ts --live --compare --limit=12
```

Without a local env file, set `OPENAI_API_KEY` in the shell and run:

```bash
npm run eval:conversations -- --live --compare --limit=12
```

There are 12 synthetic business scenarios across retail, services, cafe, school, clinic, venue and hospitality. They include compound questions, Taglish, Spanish, follow-ups, negation, conflicting policies, missing facts, action requests and injected instructions. The comparison sends the SAME evidence and history to the SAME configured model through (a) HaloDesk's answer contract and (b) a simpler direct-answer prompt. At most 24 calls, no retries, max 1,200 output tokens each. Start with `--limit=2` for a smaller paid run. Model selection respects `OPENAI_PREVIEW_MODEL`, then `OPENAI_MODEL`, then the existing gpt-4.1-mini default.

Results are written to `evaluation/results/latest.json` after each call. They include actual usage and latency. Scores remain null until reviewed against the rubric. There is intentionally no fabricated improvement percentage or dollar estimate.

Acceptance before production: review factuality, completeness, language and naturalness; require no invented successful action, contact, price or permit; investigate every omitted answerable fact. Test additional unseen businesses and a real crawl/review/chat journey. The 12 cases are an initial evaluation set, not statistical proof of general reliability.

## Remaining limitations and rollout

- Live model behavior and long conversations still need evaluation with your API configuration. Owner and preview model overrides can differ even though their answering contract is shared.
- More source text increases input token cost. Existing usage caps remain, but measure actual usage before opening guest traffic broadly.
- A source citation can be real while an interpretation is wrong. This remains a model quality evaluation concern.
- Unknown business information stays unknown. No permit, ownership, staff count, stock or appointment should be inferred from indirect evidence.
- Rescan and review to obtain improved header/footer source coverage. Existing stored snapshots are not silently modified.
- No new migration. Keep the previous deployment available for rollback. Old import/session data remains readable; old shopping-state fields are ignored.
