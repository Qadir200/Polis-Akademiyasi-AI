# CLAUDE.md

Public FAQ assistant for the Azerbaijan Police Academy (Polis Akademiyası), serving applicants, parents and the public mainly through WhatsApp: a local web chat, an admin panel and a WhatsApp Cloud API bot, all answering from a curated FAQ database. The frozen Demo V1.0 is finished; the project is now being prepared as a separate MVP (`VERSION`, MVP-1.0.0). Real WhatsApp and public production are still disabled.

**Core principle: answers come only from approved FAQ records matched locally, and any LLM failure falls back to the local answer.** By default (`presentation`) the LLM never writes answers; it only returns a JSON presentation plan (order, label, review). The opt-in `grounded` and `chat` modes are the exceptions: the LLM writes the answer from FAQ records, and a validator checks it before anyone sees it.

## User preferences

- Always talk to the user in Azerbaijani (Azərbaycan dili).
- Before making changes, explain your plan.
- Be economical with tokens: read only files relevant to the task, and don't read all 245 FAQ records. Keep reports short.

## Working rules

This is an existing project (started with Codex). Continue it; do not rebuild it or redo completed phases.

**Do not change without explicit permission**
- The frozen Demo V1.0 package in `release-artifacts/`.
- The existing premium design (`public/`, WhatsApp simulator, admin panel).
- FAQ records and their statuses. The user edits them in the admin panel, so counts will change over time; Claude never changes them without permission. Never reset the database.
- AI model configuration (`config/model-config.json`).
- Never commit `.env`, databases or `release-artifacts/` to Git, and never push without permission.

**Needs consent from an authorized administrator first**
- Sending real WhatsApp messages, making paid API calls, or deploying.

**Always**
- Never read, print or share secrets. This includes `.env`; use `.env.example` to see which settings exist.
- No unnecessary refactoring or dependencies.
- Run only the tests relevant to a change; run the full `npm test` at the end of a phase. Never report an untested result as successful.
- Update `PROJECT_STATE.md` after each phase (see the note on missing documents below).

**Work pace**
- Check FAQ counts, database and ZIP hashes, or run an end-to-end copy only when the task touches the database, FAQ, release or protected files. Do not repeat these checks for unrelated changes.
- Do no extra work, audits or analysis that the task did not ask for. If you notice an important problem, do not fix it; mention it in one sentence in the report.

## Project status (checked 2026-12-18)

| Phase | Status | Evidence |
|---|---|---|
| 1–11: chat, SQLite, admin, AI routing, WhatsApp demo, queue, backup, deployment templates | Done | Reports in the 13 Dec backup folder |
| 12–13: Gemini fix, hardening, demo-safe policy, production checks | Done | Code and `phase12_9_1`, `phase13` tests |
| Demo V1.0 | FROZEN / READY, 15 Dec 2026 | Acceptance report in the release ZIP |
| 15.1–15.2 Real WhatsApp technical prep + integration ("Real WhatsApp Phase 2") | Done according to the user's handover (40/40 target, 157/157 full); report missing | Post-freeze code: `WHATSAPP_PUBLIC_HOST`, `appsecret_proof`, verified connection states |
| 15.3 Real WhatsApp Acceptance (live Meta connection) | **Not done.** A prompt was given to Codex; no report, code or test mentions 15.3 | Blocked on external items: Meta account, number verification (earlier SMS code never arrived), public HTTPS callback, webhook verify, `messages` subscription, consented test number |
| Phase 16: OpenAI | Mock-tested only; report missing | `tests/phase16.test.mjs`. No evidence of a live API test |
| 16.2: grounded answer mode | Done, off by default in code; the user reported a live trial of 8/8 questions | `tests/phase16_2.test.mjs` |
| 16.3: answer conditions, greeting, MVP wording, test cleanup | Done; the conditions rule still needs a live check | `tests/phase16_3.test.mjs` |
| 16.4: follow-up topics, 2 x 10 s timeout, latency statistics, condition check | Done; needs a live check | `tests/phase16_4.test.mjs` |
| 16.5: AI candidates, synonyms, no yes/no, academic year, 503 wait | Done; same 40 live questions: 35 good, 5 partial, 0 wrong (before: 14/2/24). 20 unseen questions: 15 good, 2 partial, 3 missed, none invented | `tests/phase16_5.test.mjs`, `exports/ai-sinaq-16-5.md`, `exports/ai-kor-sinaq.md` |
| MVP-0: Git | Done: local repository, branch `main`, no remote | `git log` |
| MVP-1: MVP content mode | Done; default mode is still `demo` | `tests/mvp1.test.mjs` |
| MVP-0.2: search gaps, admin wording, `START-MVP.bat` | Code done; live check incomplete (Gemini 503/timeouts used up the 10 allowed calls) | `tests/mvp0_2.test.mjs`, `PROJECT_STATE.md` |
| MVP-1.0: guides, deploy fixes, portable ZIP, tag `mvp-1.0.0` | Done; deploy files still not run on a real server | `tests/mvp1_0.test.mjs`, `CHANGELOG.md` |
| Move to `src/`, `tests/`, `public/`, etc. (16 Dec) | Done; unit and release script paths fixed in phase 16.1 | `tests/phase16_1.test.mjs` |
| MVP-1.1: AI failure pause, "try again later" reply | Done; pause itself never seen live | `tests/mvp1_1.test.mjs` |
| MVP-1.2.0–1.2.1: clarifying reply to "necə müraciət edim" (FAQ-031/FAQ-224), "Menyu", 2–3 nearby FAQ suggestions when no answer | Done | `tests/mvp1_2.test.mjs`, `tests/mvp1_2_1.test.mjs` |
| MVP-1.3.0–1.3.1: `chat` answer mode (see Modes) | Done; the user switched it on in the real DB and accepted it in the simulator on 17 Dec (not a content sign-off). Real WhatsApp path untested | `tests/mvp1_3.test.mjs` |
| MVP-1.4.0: Wi-Fi chat (`START-WIFI.bat`) | Done; never tried on a real phone | `tests/mvp1_4.test.mjs` |
| MVP-1.4.1–1.5.2: multi-topic questions, 3rd attempt on server error, AI picks FAQs by meaning, one call for clear questions | Done; live Gemini trials in `PROJECT_STATE.md` (1.5.2: avg 4.4 s, 9 calls for 8 questions) | `tests/mvp1_3.test.mjs` |
| 17 Server/domain/24-7 · 18 FAQ content update · 19 Production V1.0 | Not started (deployment guide written) | Roadmap from the user's handover |

- Current version: MVP-1.5.2 (tag `mvp-1.5.2`), portable ZIP in `exports/`. Every release so far: code commit, then a separate "PROJECT_STATE yenilendi" commit, then a git tag.
- Full suite: 275/275 on 2026-12-18 (uncommitted source-display change, without `.env`); 271/271 on 2026-12-17 (commit `fa27ed2`). Older reports say 143, 155, 157 or 221.
- Test counts disagree between sources: the frozen acceptance report says 155/155; the user's handover says 157/157 full regression and 40/40 WhatsApp target tests, but no document backing 157 or 40/40 was found. Treat only a fresh `npm test` run as proof.
- Database, last known state (PROJECT_STATE, 2026-12-16 query), not a rule: 245 FAQs (221 published, 20 needs_review, 4 archived); FAQ-136 and FAQ-145 were edited and await approval. By confidence: 203 verified, 22 partially_verified, 20 unverified.
- Saved admin settings: WhatsApp enabled in `demo` mode, Gemini enabled with `answerMode: chat` (since 17 Dec), no OpenAI settings saved. Whether external calls can actually happen also depends on `.env`, which was not read.
- **Cost risk:** the 13 Dec PROJECT_STATE says `.env` then selected Gemini with `POLIS_GEMINI_AUTHORIZED=1` and a key set, and the current `.env` has the same size and timestamp. So `START.bat --with-env` may make paid Gemini calls for non-exact questions. Get administrator consent before starting with `--with-env`, or start without it.
- The handover calls OpenAI the main AI provider, but `.env.example` and the saved settings point to Gemini; OpenAI is only mock-tested.

**Next step:** see `PROJECT_STATE.md`. Live Meta work needs administrator consent.

**Still open before production:** content sign-off (18 needs_review records, 92 published records tied to 2026/2027), the organization's written approval, server/DNS/TLS/firewall, Meta account and webhook subscription, a consented live message test, an off-site restore drill and monitoring alerts.

### Missing documents

Current guides in the root: README, ARCHITECTURE, DEVELOPER_GUIDE, ADMIN_GUIDE, DEPLOYMENT_GUIDE, WHATSAPP_ACTIVATION_GUIDE, RELEASE_BLOCKERS, CHANGELOG, PROJECT_STATE. Keep them in step with the code; the first eight ship in the portable ZIP. Older copies:
- `release-artifacts/*.zip`: README, ARCHITECTURE, DEVELOPER_GUIDE, TECHNICAL_HANDOVER, FINAL_DEMO_ACCEPTANCE_REPORT, DATABASE_DOCUMENTATION, API_REFERENCE, OPERATIONS_GUIDE, REAL_WHATSAPP_READINESS_CHECKLIST and others. Read them without modifying the ZIP. They describe the old flat layout.
- `..\Polis-Akademiyasi-AI-BACKUP-13-12-2026\`: AGENTS.md, PROJECT_STATE.md (13 Dec, phase 12.2.3, 143 tests, outdated), FINAL_REPORT (10.3+11), phase 1–10 reports, VPS_DEPLOYMENT, WHATSAPP_SETUP. `..\Polis-Akademiyasi-AI - BACKUP\` is older (phases 1–8). Both backups are read-only; never modify them.
- AGENTS.md rules (carried over): work only in this folder; read only task-relevant files; minimal targeted changes; no needless dependencies or paid services; run related tests plus a final regression; short reports; update PROJECT_STATE.md after each phase; never trade safety or correctness for tokens.
- Never reproduce `WhatsApp AI Assistant üçün davranış və cavablandırma qaydaları.md` (in the backups) as new rules without asking; it is the original answer-behaviour spec.
- Not found anywhere: DEMO_V1_RELEASE_REPORT, DESIGN_SYSTEM, REAL_WHATSAPP_PHASE_1/2/3_REPORT, OPENAI_PHASE_16_REPORT, DEEP_AUDIT/POST_AUDIT/PRODUCTION_READINESS/FINAL_PRE_LAUNCH reports, CONTENT_APPROVAL, DEMO_FINAL_REPORT and WHATSAPP_FIRST_PREMIUM_DESIGN_V1_REPORT.
- The ZIP also has ADMIN_GUIDE, CHANGELOG, DEMO_CONTENT_POLICY, DEMO_RISKY_TOPICS, DEMO_SAFE_FAQ_LIST, DEMO_TO_PRODUCTION, INSTALLATION_GUIDE, PORTABLE_DEMO_INSTALL, TROUBLESHOOTING.

## Local run (as used in the handover)

```powershell
$env:PORT = '49213'
.\START.bat --with-env     # see the cost risk above
```
Chatbot `http://127.0.0.1:49213/`, admin `/admin/` (WhatsApp simulator is in admin → WhatsApp), `/healthz`, `/readyz`. Without `PORT` the default is 8765.

## Design

Premium design is a priority; do not change it without explicit permission. WhatsApp simulator (`public/admin.css`, `.wa-phone`) imitates WhatsApp colours (light `#efeae2`/`#075e54`, dark `#0b141a`/`#202c33`). Admin tokens in `public/admin.css` `:root`: ink `#142641`, accent `#193c6d`, muted `#465b78`, gold `#be9849`, line `#ccd6e7`; dark theme background `#101a2c`. The handover's palette (`#0B1628`, `#142B49`, `#2563EB`, `#C5A66A`, `#F4F7FB`) does **not** appear in the code; DESIGN_SYSTEM.md is missing. Never add fake emblems, badges, statistics or connection statuses, and never present simulator features as real WhatsApp ones.

## Commands

Node >= 22.13 (uses `node:sqlite`), ES modules, no build step or linter. The only npm dependency is `openai`. Excel import/export needs `python` on PATH (standard library only).

```powershell
npm start                                   # runs START-MVP.bat (Windows): MVP, port 49213, loads .env (cost risk)
npm run demo                                # http://127.0.0.1:8765/, admin at /admin; does NOT load .env
.\START.bat --with-env                      # same, but loads .env
.\START-MVP.bat                             # MVP mode on 49213 with .env (cost risk), opens /admin/; refuses a busy port
.\START-WIFI.bat                            # also opens the chat only to phones on the same Wi-Fi (POLIS_LAN_HOST, port 49214)
npm test                                    # all tests (node --test)
node --test tests/phase4.test.mjs           # one file
node --test --test-name-pattern="Gemini" tests/phase4.test.mjs

.\scripts\CREATE_ADMIN.ps1 -Username name   # interactive password prompt, run by a person
node src/faq-admin.mjs stats                # also: unanswered, add, edit, approve, archive, backup
node src/faq-restore.mjs <faq-backup-*.sqlite>    # writes a new faq-restored-*.sqlite
node src/backup-operations.mjs create       # or: check
node src/operations-check.mjs readiness     # or: liveness, wait-ready (30 s, used by systemd), backup, snapshot (default PORT here is 49213)
```

- If the default port is taken, the server picks a free one and prints it. An explicit `PORT` gets no such fallback.
- `POLIS_FAQ_STORE=memory` runs the server on a throwaway in-memory DB seeded from JSON.
- `POLIS_FAQ_RESTORE_FILE=<faq-restored-*.sqlite>` runs against a restored copy.

## Request flow

`POST /api/answer` → `hybrid-ai.answer` → `rag-service.plan` → `answer-provider` (matching) → optional LLM → `rag-service.finish` (records anonymous totals)

| Module (`src/`) | Role |
|---|---|
| `server.mjs` | HTTP server, wiring, static asset allowlist. Binds to 127.0.0.1 only and checks Host/Origin |
| `answer-provider.mjs` | Text normalization, PII/restricted-input blocking, exact, alias and fuzzy matching, fallback replies |
| `rag-service.mjs` | Splits multi-part questions, gathers evidence, picks the planned mode, validates model config |
| `hybrid-ai.mjs` | LLM gating, budget reservation, retry, output validation, caching |
| `grounded-answer.mjs` | Grounded mode: Azerbaijani system prompt, JSON schema, question masking, output validator |
| `openai-provider.mjs`, `gemini-provider.mjs` | Adapters. Payloads are in OpenAI Responses form; the Gemini adapter translates them |
| `faq-repository.mjs` | Loads the JSON seed; `publicationState()` decides `public`, `stale` or `withheld` |
| `faq-store.mjs` | SQLite schema and all DB access, FAQ validation, history, backup |
| `faq-db-paths.mjs` | Data directory, snapshot filenames, legacy DB migration |
| `admin-api.mjs`, `admin-auth.mjs` | Admin routes; scrypt passwords, in-memory 1-hour sessions, login throttling |
| `whatsapp-service.mjs` | Webhook, conversation composition, queue worker |
| `whatsapp-queue-store.mjs`, `whatsapp-transport.mjs`, `whatsapp-menu.mjs` | Durable queue, Graph API/demo transport, az/en/ru menus |
| `faq-restore.mjs`, `backup-operations.mjs`, `deployment-integrity.mjs`, `production-config.mjs`, `operations-check.mjs` | Operations CLIs used by systemd units |
| `semantic-search.mjs` | Placeholder for embeddings; not wired into the server |

`public/` holds framework-free frontend code. The CSP is `default-src 'self'`, so no inline scripts/styles or CDN assets. New files must also be added to the `assets` list in `server.mjs`.

### Modes

- `LOCAL_FAQ`: exact matches, blocked input or not enough evidence. No API call.
- `MINI_AI`: a simple, non-exact question.
- `MAIN_AI`: multi-part, or 22+ words.

These modes describe routing. Separately, the admin setting `answerMode` picks what the LLM does:

- `presentation` (default): ordering and labels only. The setting is omitted from the saved row, because `reserveAi` compares the stored JSON with the current settings and older rows do not have it.
- `grounded`: the LLM gets the masked question and the matched records (not the related ones) and returns `{ answer, faq_ids, insufficient }`. It uses the mini model when that model allows at least 400 output tokens (Gemini), otherwise the main model (OpenAI). `gemini-3.8-flash` took 21 s for one answer on 2026-12-16, too slow for chat; `presentation` still sends multi-part questions to it unless automatic routing is off. `checkGrounded` rejects unknown or missing FAQ IDs, and any number, date, link, phone, email, month or spelled-out number not found in the records. It also rejects an answer that drops "yalnız", "ayrılmadan", "istisna" or an academic year when a record it used has it (`CONDITION`). In `chat` mode the second try names the dropped words (`missed`); if it fails too, the record's own sentence with the word is appended (`CONDITION_ADDED`). It does **not** catch other changed meaning (for example a flipped negation), so people must review real answers before public use. `insufficient` shows the standard "unavailable" reply. Outcomes are counted as `GROUNDED_*` in `ai_answer_totals`; provider failures are split into `TIMEOUT`, `NETWORK`, `RATE_LIMIT`, `SERVER`, `ACCESS`, `REQUEST` and `INCOMPLETE`. Grounded calls get 10 s per attempt, `presentation` 8 s; both retry once, also after a timeout (a timed-out call may still be billed). `ai_latency` keeps daily response times and timeouts per model, never text.

- `chat` ("Söhbət", MVP-1.3+, not the default): grounded rules, but the AI answers every message, greetings and small talk included; facts still come only from FAQ records (`chatInstruction`, `chatFormat`, `checkChat` in `grounded-answer.mjs`). A masked message with no FAQ match still goes to the AI. When the local match is not clear, a first call (`choose`, `chooseInstruction`/`checkChoice`) has the AI pick up to 5 FAQs by meaning from the list of visible questions, then a second call writes the answer; a clear match skips the pick (one call), and if the AI finds that record unfit the full-list pick follows (`search: true`). Courtesy messages (`isCourtesy`) skip the pick. Hardcoded FAQ IDs in `answer-provider.mjs` apply only while that FAQ's question text is unchanged, so admin edits are respected. A failed pick is retried once; then the bot does not claim "no information". The menu opens on "menyu" or when the AI reply fails.

**Held records (MVP):** a withheld or stale record returns `heldMessage` (short text with the first `officialContacts` phone, `held: true`, no contact block, no source shown; the source stays in the object for "mənbə"). In `chat` mode a held part gets an empty candidate group, so `choose` searches the visible questions only; no pick, a failed pick or an AI "unknown" shows `heldMessage` without a second call. In MVP `unavailable()` (no match) also returns `heldMessage` with `standard: true`, and an AI "unknown" reply is replaced by it, so every "no information" reply is the same. "mənbə"/"link" (`sourceRequest`) is handled in `hybrid-ai.answer` for the web chat and in `whatsapp-service` compose.

**Failures (all AI modes):** a server error gets up to 3 attempts. After 6 consecutive failures the AI is paused for 60 s (shown in admin), then one call probes recovery. Key, quota and request errors never pause. A question that needed the AI gets "bir az sonra yenidən yazın" on failure, plus 2–3 nearby FAQ questions where there are any. Limits in `config/model-config.json` (raised with the user's consent): `maxInputTokens` 20000, `maxApiAttemptsPerMinute` 12 (lowered from 20 on 2026-12-20: Gemini returned 429 after 15 calls in a minute).

**Candidates (`grounded` only):** when the local search finds nothing certain, `candidates()` in `answer-provider.mjs` offers up to 4 visible records (score at least 0.3 and within 0.2 of the best). The AI must cite the ones it used or return `insufficient`; a rejected answer or an error shows "unavailable", never a candidate's text. Withheld, blocked, exact and alias questions produce no candidates. `maxInputTokens` usually leaves room for about 3 records. Counters: `CANDIDATE_SELECTED`, `CANDIDATE_NONE`. Generic words ("edim", "lazımdır") are dropped only here: results with and without them take turns, so neither ranking loses its best match.

**Uncovered part:** the AI names an unanswered topic in `missing`; `missingNote()` shows it only in the user's own words, otherwise a generic sentence.

**Official contacts:** `blockedEvidence()` lets a record reach the AI when its only phones/emails are those in `officialContacts` (`config/content-policy.json`). User input still goes through the stricter `blockedInput`.

**Yes/no:** a leading "Bəli"/"Xeyr" is kept only when the user asks the record's own main question; `neutral()` removes it everywhere else, because synonyms such as "pulsuz" and "ödənişli" reverse its meaning.

An LLM call needs all of: every part of the question answered locally (or candidates, see above), AI enabled in admin settings, `POLIS_<PROVIDER>_AUTHORIZED=1`, and an API key. `POLIS_AI_PROVIDER` defaults to `openai` in code, while `.env.example` sets `gemini`. Models, prices and limits live in `config/model-config.json`; budgets are tracked in micro-USD.

## FAQ data

- `data/FAQ_MASTER.json` (245 records, categories A–F) **only seeds an empty database**. After that the source of truth is `faq-local.sqlite`, so editing the JSON does not change an existing install. Use the admin panel or `faq-admin.mjs`.
- Every add, edit or import resets a record to `needs_review`/`unverified`. It goes public only after approval.
- Sources must be HTTPS on `pa.edu.az`, `mia.gov.az`, `dim.gov.az` or `e-qanun.az`.
- Every change bumps `revision`, which invalidates the index and AI cache. Admin edits send the expected revision for optimistic locking.
- Restore requires FAQ-001 to FAQ-245 to exist, so archive records rather than deleting them.
- `POLIS_CONTENT_MODE` picks the content policy; check it first when a published answer doesn't show. An invalid value stops the server.
  - `demo` (**default**): demo-safe. Holds back every record of the current cycle (`academicYear` in `config/content-policy.json`) and anything not `verified`.
  - `mvp`: shows `verified` records that are still current. Unapproved ones return only their official source link and the contact, never their text. Records with `last_verified` older than `maxVerifiedAgeDays` (365) count as stale.
  - Without it, the older `POLIS_DEMO_SAFE_CONTENT=0` still turns demo-safe off with no MVP rules.
- The seed's `verified` status did not come from an admin approval (the history table was empty on 2026-12-16), so the Academy must sign off content before public use.
- `node scripts/export-review.mjs exports/<new-file.xlsx>` (`exports/` is git-ignored) writes the Academy review sheet from a read-only database. The regular Excel import rejects existing IDs, so corrections have to be entered in the admin panel.

**Yearly update:** dates use Asia/Baku and the academic year rolls over on 1 September. Update `academicYear`, the deadlines and the FAQ-ID lists in `config/content-policy.json`. The lists only matter for old records without `admission_scope`; records edited in the admin panel use their own scope and dates. FAQ IDs are also hardcoded in the `aliases`, `durations`, `followups`, `notAdmission` and `examples` tables in `answer-provider.mjs`. "Bəs qiyabi?" goes to FAQ-131 after an admission topic and to FAQ-102 otherwise; a withheld admission record passes on only its ID (`topicId`) for this.

## WhatsApp

- The webhook verifies the HMAC signature and the business/phone IDs, then queues AES-256-GCM-encrypted messages in SQLite. The key is derived from the app secret plus both IDs, so changing any of them makes queued messages unreadable.
- An ambiguous send is marked `uncertain` and **never resent**, to avoid duplicates. Only a 429 is retried, once.
- The greeting appears only in the first message of a conversation, which ends after 15 idle minutes. The admin simulator keeps the same kind of context per operator (topic ID and language, never the text).
- With `POLIS_CONTENT_MODE=mvp` no user-visible text may say "Demo". `admin.js` picks the wording from `data.mvp`; `server.mjs` replaces phrases in `index.html`, so update both when that page's text changes.
- `demo` mode uses a fake transport and never calls an LLM. The admin simulator is local too, but it does call the LLM (paid) when AI is enabled and `answerMode` is `grounded` or `chat` (the real DB is set to `chat`). `real` mode also needs `WHATSAPP_REAL_AUTHORIZED=1`, an access token and a public host.
- `renderAnswer` shows the answer text only. Source and link appear when the answer is withheld (demo mode only), too long, or the user writes "mənbə"/"link" (source of the last topic ID); the academic year is added only when the text does not name it; the verification date is never shown. The web chat is unaffected.
- The FAQ is Azerbaijani only. English and Russian get translated menus and a few aliased questions, not translated answers.

## Rules to preserve

- Never send context IDs or WhatsApp identifiers to an LLM. Send only approved FAQ content, with one exception approved by the user for `grounded` and `chat` modes: the current question, after it passes `blockedInput` and goes through `maskQuestion` (numbers, phones, emails and links masked, 300 characters). Never store or log it; the cache key holds only an HMAC of it. `presentation` mode sends no user text.
- Do not store or log question text. Statistics are aggregate counts, and WhatsApp event IDs are stored as HMAC digests.
- Run user input through `blockedInput`/`blocked` before using it.
- Requests carrying `X-Polis-Public-Ingress` (set by Caddy) may reach only `/healthz` and `/webhooks/whatsapp`. Admin and chat stay local.
- Exception: when `POLIS_LAN_HOST` is set (a private IPv4), a second listener opens only the chat (`/`, its own files, `GET /api/topics`, `POST /api/answer`) to that private Wi-Fi (`src/lan-access.mjs`, `START-WIFI.bat`). Admin, the simulator, the webhook, `/healthz` and `/readyz` are never opened there; the listener itself decides this, not a client header.
- Backups and restores clear queued message payloads. Restores also switch AI and WhatsApp off.
- User-facing text and error messages are in Azerbaijani; identifiers and code comments are in English.

## Tests

- Tests make no real API calls: pass fakes through the options of `createHybridAI`, `createWhatsappService` and the provider/transport factories (`env`, `provider`, `clock`, `date`, `fetchImpl`).
- Use `openFaqStore({ memory: true })`. `backup()` and restore still write real files to the data directory, which is the project root unless `POLIS_DATA_DIR` is set.
- Tests must remove the files they create, including the `-shm`/`-wal` files of a database whose server was killed. A `faq-restored-*.sqlite-shm`/`-wal` file without a matching `.sqlite` is a leftover from older runs; ask before deleting it. Never delete the `-wal`/`-shm` files of `faq-local.sqlite`.

## Deployment

Target: a Linux VPS with the systemd units in `deploy/`, Caddy in front (`Caddyfile.production.example`), port 49213, code in `/opt/polis-akademiyasi-ai` (read-only) and data in `/var/lib/polis-ai`. The units cover the app, daily encrypted backups, off-site copy through rclone, and monitoring.

Production refuses to start without `POLIS_CONTENT_MODE`; `deploy/app.env.example` is the server `.env` template (`mvp`, no keys).

At startup the app is checked against an integrity manifest. Add new runtime files to `runtimeFiles` in `src/deployment-integrity.mjs`, and regenerate the manifest on each deploy.

### Paths and the release script

- `tests/phase16_1.test.mjs` checks that every project file named in an `Exec*` line of `deploy/*.service` exists. The units have not been run on a real server since the move to `src/`.
- `node scripts/build-demo-release.mjs <new stage folder> <backup.sqlite>` builds an unzipped package. It takes the project root from its own location and refuses to write into `release-artifacts/` or an existing folder.
- The script reads the project's `.env` to check that no secret ended up in the package, and reports only the variable name. To avoid reading the real `.env`, run it from a temporary copy of the project without that file.