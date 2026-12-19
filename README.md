# Brévan 2.0

**Team 48 · Wael & Benjamin**

[Live application](https://brevane-kaoly.vercel.app/) · [Interactive call demo](https://brevane-kaoly.vercel.app/#demo) · [Presentation and pilot offer](https://brevane-kaoly.vercel.app/presentation.html) · [AI architecture](https://brevane-kaoly.vercel.app/architecture.html)

No login required. Select **Without AI** for manual examples or **AI agents** for live drafting. Choose **Play full demo** to run a repair from the first call to a simulated payment. The exercise writes to its own workspace. No email, bank transfer or external invoice is sent.

![How we used AI to research, build and test Brévan 2.0 and how each case moves through the system](public/architecture.png)

[Full-size SVG](public/architecture.svg) · [Download the diagram](https://brevane-kaoly.vercel.app/architecture.png)

Brévan 2.0 connects each service call to payment. Rules flag possible billing gaps and disputes. AI agents use case history to draft quotes, invoices, reminders and renewals. Staff approve every critical decision.

## Evidence and limits

At the 30 November 2026 cutoff, 55 Lyon repairs warrant a billing check, 2,348 invoices were overdue and 48 expired contracts had no matching renewal email in the contracts mailbox. The figures come from the [official synthetic case](https://github.com/abhinxx/kaoly-hackathon-2026/tree/c15718258f037136489e2aea5a8225390ad3687d). These risks overlap. We have yet to measure actual time saved or incremental margin.

Our proposed six-week Lyon pilot starts with a €1,200 evidence review. Further work needs approval. The total including that review is capped at €4,800 before tax. The [presentation](https://brevane-kaoly.vercel.app/presentation.html) explains the budget and success criteria.

## Walk through the evidence

These links open the live guest workspace without a login. Each link filters the underlying records. Opening a record does not send anything.

| Check | Live record | What to verify |
| --- | --- | --- |
| Billing | [LY26-3653](https://brevane-kaoly.vercel.app/#billing-check) | A resolved Lyon repair at an indicative €413 before tax. Verify grouped invoices and coverage. |
| Collection | [LY-F2026-00910](https://brevane-kaoly.vercel.app/#disputed-invoice) | Open the row. A dispute suspends reminders despite the overdue balance. |
| Renewal | [CT-IDF-0206](https://brevane-kaoly.vercel.app/#renewal-check) | A prior annual fee of €2,920 before tax. Check other channels before preparing a new offer. |

### Verify the figures from source

After the build, run `python tests/evidence.py --live` from the repository root. This read-only check independently reads the original CSV exports and mailbox, recomputes counts and amounts in cents and compares them with a fresh guest workspace. It uses no model calls. Omit `--live` for offline calculations with the downloaded exports.

| Source at 30 November 2026 | Selection | Result |
| --- | --- | --- |
| Lyon jobs, parts, contracts, assets and invoices | Resolved weekday repairs recorded within 42 days, no identified coverage, parts, linked bill or customer invoice within 42 days. Travel plus time at indicative rates. | 55 visits · €11,492 excl. VAT |
| Sage and EBP invoice ledgers | Past due and still unpaid at the cutoff. Check disputes and bank credits before collection. | 2,348 invoices · €1,950,575.96 incl. VAT |
| Contract register and outgoing contract emails | Expired explicit renewals since December 2025 without a matching renewal subject. Other channels may contain an offer. | 48 contracts · €60,230 prior annual fees excl. VAT |

These are separate measures. None establishes additional revenue or cash recovered. See [the calculation](tests/evidence.py) and [the production selection rules](preparer.py).

The [pilot calculator](https://brevane-kaoly.vercel.app/presentation.html#pilot) changes with your assumptions. The figures above come from the case export. Workspace edits can change the active queues.

1. Open a home indicator. Read the calculation and source files, then open its review queue. In Lyon, visit LY25-6159 illustrates how a missing link can flag a job for review. Check coverage and grouped invoices before drafting anything.
2. Open the invoice ledger. Filter by overdue age and customer. A dispute pauses collection. An imported file is evidence for review, not a direct bank feed.
3. Review expiring contracts. Of 111 expired explicit-renewal contracts, 63 had a matching offer in the contracts mailbox. For the other 48, check the remaining channels first. For active contracts, the scheduler uses one calendar month before a verified expiry date.
4. Start the guided call. Watch the same case ID pass through dispatch, stock, the field report, billing and settlement. The example uses simulated approval, €165 before tax, €55 direct costs and a €198 payment including tax. The €110 contribution is illustrative.

## How it works

The service desk records the request and identifies the customer and equipment. A case has one current step, an event history, an owner when assigned and a revision number. The server rejects stale updates, prevents duplicate payment references, checks technician conflicts and reserves stock. A failed inspection can send work back for correction.

- **Research and build.** We compared the French case interviews, service records, emails, contracts and accounting exports. Codex and Claude assisted parallel work on the workflow, imports, interface, testing and presentation. Python normalizes the source exports. React displays the evidence. Node functions on Vercel run the transitions. Redis stores changes and history.
- **Model selection.** GPT-5.4 helps with technical qualification and field report checks. GPT-5.4 mini drafts quotes, invoices, reminders and renewals. GPT-4.1 mini can take over on selected model access errors. GPT-4o mini summarizes imports and departmental reviews. Critical financial amounts and permission checks are handled by code. The AI output is a draft.
- **Workspaces.** The guest experience is for synthetic records. Anyone with a guest sharing link can edit that workspace. Team accounts use individual sessions and assigned roles. Management imports a bank statement and accounting matches a unique credit. A file cannot establish its own authenticity.
- **Limits.** No direct telephone, Sage, EBP, bank or messaging integration. Employees confirm external actions. One part per visit and one invoice per case are supported. Deployment at company scale requires further storage, identity, security and integration work.

## Code map

| Entry point | Responsibility |
| --- | --- |
| `collecte.py`, `preparer.py` | Read official exports at a fixed commit and derive minimized projections. |
| `src/Suite.jsx`, `src/Desk.jsx` | Navigation, identity and case handling. |
| `src/CallDemo.jsx`, `src/callScenario.js` | Isolated exercise using the same API as the main UI. |
| `stages.js`, `cycle.js` | State transitions, roles and financial checks. |
| `accounts.js`, `worker.js`, `store.js` | Session, API, authorization and persistence. |
| `operations.js`, `workspace.js`, `engine.js` | Ledger, quote follow-up, imports and business rules. |
| `agents.js`, `src/FlowDetails.jsx` | Model routing and step evidence. |
| `public/` | Standalone presentation and architecture assets. |

## Reproduce the build

Use Node 24, Python 3.11 or later and access to the official data repository. The build downloads source files into the ignored `data/` folder. This public repository contains no raw case exports. Run these commands from its root.

```sh
npm ci
npm run check
npm run vercel
```

Deploy the generated `vercel-out/` folder to Vercel. Set `OPENAI_API_KEY`, `KV_REST_API_URL` and `KV_REST_API_TOKEN` on the server. Set `CRON_SECRET` to protect the daily renewal run. Never bundle those values into the frontend.

## Checks

Point `BREVANE_URL` at a test deployment. The online checks default to the hosted application. Use test data only.

- `npm test` reads ten workflows across the combined, Paris and Lyon views.
- `node tests/manual.mjs` creates an isolated case without model calls. It checks revision conflicts, roles, stock, a disputed invoice, partial settlement, duplicate rejection and a quote follow-up.
- `node tests/accounts.mjs` requires a dedicated preview URL. It creates a persistent test administrator and a second account, checks sign-in and roles, revokes the second account and signs out.
- The optional `--ia` suites in `tests/online.mjs` and `tests/cycle.mjs` use **paid** model calls and write test records.

## Credits

Kaoly Hackathon and the Brévane synthetic dataset. OpenAI, Claude, Codex, ChatGPT Sites, React, TypeScript, Vite, esbuild, Lucide, Fontsource, Bricolage Grotesque, Geist, Vercel Functions and Upstash Redis.
