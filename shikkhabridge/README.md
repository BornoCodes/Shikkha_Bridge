# ShikkhaBridge · শিক্ষাব্রিজ

A learning recovery workspace for students catching up after time away from school. The application has a React and TypeScript view layer, NestJS controllers and services, TypeORM models in MySQL, and a FastAPI service for study material. Tailwind CSS is used alongside the dashboard stylesheet.

## Run locally

1. Copy `.env.example` to `.env`. Set unique database passwords and a randomly generated JWT secret of at least 32 characters.
2. Optionally set `ADMIN_EMAIL` and `ADMIN_PASSWORD` to bootstrap the first administrator. The password must be at least 12 characters. Registration can create student and teacher accounts. An administrator approves teachers before they can post.
3. Run `docker compose up --build -d` and visit `http://localhost:3000`. Sign in from the avatar menu to sync progress and use the shared marketplace.
4. For a browser-only demo, run `npm ci` and `npm run dev`. Demo progress is stored in this browser. The bundled lessons have narrated clips, transcripts, and quizzes.

Run `npm run build` and `npm run api:build` to type-check and build the web and API applications.

## MVC structure

The React and NestJS applications are grouped by feature. Look for `lessons`, `workspace`, `study`, `marketplace`, `tutoring`, `accounts`, and `moderation` inside `src/features/` and `server/features/`.

| Layer | React | NestJS |
| --- | --- | --- |
| Models | `*.model.ts` files define client data and derived values. | `*.model.ts` files define the TypeORM entities and persisted data. |
| Views | `*.tsx` components render pages and hand user actions to controllers. | The API returns JSON for the React views. |
| Controllers | `use…Controller.ts` hooks handle forms, API calls, and state changes. | `*.controller.ts` files handle HTTP routing and authorization, then call services. |
| Services and modules | `src/shared/api.ts` handles HTTP transport across features. | Services implement feature behavior. Feature modules register controllers and dependencies in `server/app.module.ts`. |

For lesson publishing, follow `src/features/lessons/Publish.tsx` into `usePublishingController.ts`. The request reaches `server/features/lessons/lessons.controller.ts`, which calls `lessons.service.ts`. `lessons.model.ts` defines the stored lesson and segment materials. `lesson-materials.ts` prepares segments and calls the FastAPI service.

FastAPI starts in `ai/app.py`. The `ai/shikkha_ai/` package separates transcription, study materials, and assessment into `routes.py` and `service.py` files. Request schemas are in `models.py`, and the study model client is in `providers/`. Existing API paths and MySQL entity names are preserved.

## Account workspaces

- **Student** accounts see video lessons, quizzes, assignments, progress, the notes marketplace, and Tutor Chat.
- **Teacher** accounts see an approval notice until an administrator approves them in **Moderation**. The teacher dashboard then exposes **Publish Video Lesson**, **My Published Lessons**, and **Tutor Chat**. Teachers publish by pasting a YouTube link and can manage captions and study materials. To remove a lesson from the catalog, open it under **My Published Lessons** and choose **Delete lesson**. The app asks for confirmation.
- **Admin** accounts open the administration dashboard and **Moderation** for teacher approvals, reports, and disputes.

The API checks roles for publishing, student quizzes and progress, and moderation. An open teacher dashboard checks for approval updates. Choose **Check approval status** to refresh immediately.

## Study workflows

Students can build a plan from their available minutes, add reminders to the calendar, watch lesson segments, generate DOCX notes, and submit timed quizzes to unlock subsequent segments. After finishing a course, they can generate and submit a two-question assignment. Quiz results feed weak-topic recommendations, flashcards, the mistake notebook, an exam simulator, progress tracking, and the forest.

An approved teacher pastes one YouTube link for the entire lesson. Each segment has a title and start/end times in whole seconds on the original video’s timeline, such as `0–90` followed by `90–210`. Add segments in chronological order. Adjacent ranges and gaps are allowed. Overlaps, negative times, and empty ranges are rejected. ShikkhaBridge adds up the selected ranges to determine the lesson duration.

The server stores the original YouTube link and video ID on the lesson. Segment records hold the time ranges and their own study materials. The embedded player reuses the original video ID with the selected range and pauses at the end of that segment. The student player records completed segments automatically when playback reaches the segment’s end. Both playback and caption import use the same original timeline. Public and unlisted videos work when the uploader allows embedding. Standard, shortened, Shorts, and live replay links are accepted. A timestamp on the pasted URL is replaced by the explicit segment ranges. Lessons saved with individual segment links continue using those links.

### Automatic YouTube study materials

Students can open **Read transcript** for the original timestamped captions, **Notes** for short study bullets, and **Summary** for a short overview. The quiz and assignment use the lesson's content. When a segment contains too little study content for a quiz, completing playback lets the student continue. Existing study packs are refreshed from stored transcripts without another caption request.

For link-only publishing without teacher OAuth, [create a TranscriptAPI account](https://transcriptapi.com/signup) and open the [API Keys dashboard](https://transcriptapi.com/dashboard/api-keys). In ShikkhaBridge, sign in as an administrator and open **Moderation → TranscriptAPI settings**. Paste the key and choose **Verify and save key**. ShikkhaBridge verifies it with TranscriptAPI’s video-info endpoint, which uses no transcript credit, then saves the key encrypted in the database. A saved key takes effect immediately.

To enable this form in a self-hosted deployment, set a stable `TRANSCRIPT_API_STORAGE_KEY` on the server using `openssl rand -base64 32`. The `TranscriptApiSetting` entity stores the encrypted key. With `DB_SYNC=false`, provision its table with your normal schema migration process before enabling the form. You can also configure `TRANSCRIPT_API_KEY` in the server environment and recreate the API service. An administrator-saved key takes precedence over the environment key.

Once configured, an approved teacher can publish a YouTube link and segment time ranges. ShikkhaBridge fetches the available captions, uses their timestamps to select the segment text, and prepares notes and a quiz for each segment. It temporarily reuses caption tracks across segments to limit requests. Open **My Published Lessons** to see preparation status and retry older segments. TranscriptAPI uses its own API credits and requires an available caption track, including eligible auto-generated captions. [TranscriptAPI reference](https://transcriptapi.com/docs/api/#youtube-transcript)

Google OAuth is also supported and is tried first when the teacher has an authorized channel.

1. Enable YouTube Data API v3 in [Google Cloud Console](https://console.cloud.google.com/). Configure the OAuth consent screen and add the teacher accounts as test users while the app is in testing.
2. Create a **Web application** OAuth client. Register `PUBLIC_ORIGIN` plus `/api/youtube/callback` as an authorized redirect URI. Set `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, and `YOUTUBE_TOKEN_KEY` in the app environment. Generate the encryption key with `openssl rand -base64 32` and keep it stable.
3. In **Publish Video Lesson**, the teacher selects **Connect YouTube** and authorizes the channel that manages the videos. Publishing a link then queues its transcript, notes, and quiz automatically. Use **Prepare study materials** or **Retry preparation** to process existing segments. A durable database record tracks each segment and stores completed materials for reuse.

YouTube requires permission to edit the video to download its captions through the official API. This flow uses a downloadable caption track, including eligible auto-generated tracks that YouTube exposes to the channel. A public link or captions visible in the YouTube player alone do not grant download access. If a track is still being processed, retry after it becomes available in YouTube Studio. Teachers can also paste a transcript or import a VTT, SRT, or TXT caption file. Videos remain watchable when automatic materials are unavailable. The OAuth authorization uses Google's `youtube.force-ssl` scope, and public deployment may require Google OAuth verification. [YouTube captions API](https://developers.google.com/youtube/v3/docs/captions/download)

### Audio fallback for videos without downloadable captions

Set `OPENAI_API_KEY` for Whisper and add the exact trusted media hostname to `VIDEO_HOSTS`. In **Publish Video Lesson**, open **Add original audio or video** to set one optional source for all segments. Supply the original audio or video file as a direct HTTPS URL from an approved host. Use a source with the same timeline as the YouTube video. To override it for a single segment, edit that segment’s source under **Study materials for published lessons**. The existing start and end times are applied to the source file, so a single original can serve multiple segments.

When the captions API cannot provide a track, ShikkhaBridge extracts the source audio with FFmpeg, transcribes it with Whisper, and saves the transcript, notes, and quiz. This fallback also works before the teacher connects YouTube. Source files must be at most 100 MB, and the selected excerpt must be at most 20 minutes. Keep signed links valid until processing completes. Source URLs are omitted from lesson responses. Audio transcription is billed by OpenAI. Caption-based preparation can continue with the built-in study tools when no OpenAI key is configured.


## Notes marketplace

Students post notes with a description and optional image, PDF, Word, or text attachment up to 750 KB. Ten distinct positive requests open a 24-hour auction. Other users can place increasing whole-taka bids. The winning bidder may start checkout after the auction closes. The NestJS server verifies the provider's transaction, amount, currency, invoice, and payment ID before unlocking the attachment. Administrators can review reports and resolve disputes.

For bKash, set `BKASH_BASE_URL` to the versioned merchant API root issued by bKash, and configure `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, and `BKASH_PASSWORD`. Use a bKash sandbox merchant first and set `PUBLIC_ORIGIN` to the HTTPS origin registered for callbacks. Live payments require merchant onboarding. Use the sandbox payer wallet and test OTP supplied by bKash. The callback must be reachable by the payer's browser and registered with bKash.

### Seller settlement

After a verified payment, the seller can request a payout from the Auctions page. The admin approves the request from Moderation. Each sale has one payout record and uses its auction ID as the permanent provider idempotency key. A disputed sale is held until the dispute is resolved. The payout amount is the winning bid in BDT. Merchant fees and payout fees are not deducted by this implementation.

Checkout credentials authorize collections. To send seller funds, obtain a sandbox bKash B2C or disbursement account and its merchant-specific API onboarding documentation. Configure `BKASH_DISBURSEMENT_URL` to the approved merchant adapter endpoint and `BKASH_DISBURSEMENT_TOKEN` to its bearer credential. The adapter must authenticate to the merchant-specific bKash disbursement API. This repo implements the following adapter contract. The adapter is supplied by the merchant or implemented against its provisioned provider specification.

- Accept `POST` with the bearer token plus an `Idempotency-Key` header. The JSON body contains `reference` (auction ID), `currency` (`BDT`), `amount` (decimal string), `recipient` (normalized test wallet), and `checkoutTransaction`.
- On every retry for the same reference, return the state of the same transfer. Never submit a second transfer for that key. Return JSON containing the matching `reference`, `amount`, `currency`, and `recipient`, plus `status` (`pending`, `paid`, or `failed`). For `paid`, include the verified provider `transaction` receipt.
- Reconcile timeouts and pending statuses by returning the state of that original provider transfer. Use test wallet numbers and sandbox funds during verification.

## Tutor Chat and Google Meet

A signed-in student can start a private conversation with any approved tutor. The tutor sees new conversations in **Tutor Chat**. Both participants can send messages and return to their chat history. Booked consultation slots also lead to the same conversation.

The tutor can paste an existing Google Meet link in the chat workspace. The student opens it in a new tab and uses Google's admission controls. Chat and link sharing use the app's own account system.

The Docker Compose setup is for local development. TypeORM schema synchronization is enabled for the initial database. Add schema migrations, operational backups, and your deployment configuration before a production rollout.

## Notes auctions and wallet

Students can open **Notes Auctions**, **My Notes for Sale**, **Notes Requests**, **My Purchases**, and **Wallet** from the sidebar. Admins review listings, payment orders, disputes and withdrawal requests under **Marketplace Moderation**. Under **Request Moderation**, approved teachers can flag important requests, and admins can merge or remove requests. The API checks auction and request deadlines automatically while it is running.

For a classroom demo, set `TRADING_SANDBOX=true` before starting the API against a fresh database. Students can create and confirm test payments in **Wallet**. To try a sale, submit a PDF as a student, approve the listing as an admin, then bid or buy from a different student account. For a demand round, submit and join a request, then claim it as a seller. Once the submission window ends, approved PDFs open for bidding automatically. Admins can adjust the threshold and time windows for a demo.

For live bKash checkout, use a separate database and set `TRADING_SANDBOX=false` before starting the API. Set `PUBLIC_ORIGIN` to the HTTPS app origin and configure the `BKASH_BASE_URL`, `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, and `BKASH_PASSWORD` supplied by bKash. The hosted return endpoint is `/api/trading/callback/:id`; it checks the payment with bKash before crediting the order. The reconciliation job rechecks incomplete orders. Auction bids use wallet funds already held for the bidder. Buy Now and paid tutor consultations also support direct checkout.

Set `TRADING_PAYOUT_KEY` to a stable 32-byte key encoded as 64 hexadecimal characters to enable encrypted payout destinations in live mode. Payouts require admin review and a recorded transfer reference after the merchant completes the transfer. Dispute refunds go to the buyer's wallet. Free tutor bookings and the Google Meet chat workflow remain available. Use `DB_SYNC=true` for the classroom Compose setup, or apply the corresponding schema changes before starting the new API when schema synchronization is disabled.

## Feature 8 — AI flashcard collections on Windows

1. Install Docker Desktop for Windows with its WSL 2 engine, then start Docker Desktop.
2. Extract the ShikkhaBridge project ZIP. Open PowerShell in the folder containing `compose.yaml`.
3. Copy the configuration template with `Copy-Item .env.example .env`. Edit the copy with `notepad .env`.
4. Set unique values for `DB_PASSWORD`, `DB_ROOT_PASSWORD`, and a `JWT_SECRET` of at least 32 characters. For local wallet testing, set `TRADING_SANDBOX=true` before first startup. Set `GEMINI_API_KEY` to a key from Google AI Studio. The default `GEMINI_STUDY_MODEL` is `gemini-2.5-flash`.
5. Run `docker compose up -d --build`. The default Compose development configuration synchronizes the TypeORM schema and creates the `flashcard_collection` and `flashcard` tables in MySQL. Deployments that disable schema synchronization need to apply the equivalent schema migration before starting the new API.
6. Open `http://localhost:3000`, create or sign in to a student account, and choose **Flashcards** from the sidebar. Select a lesson or a video segment with a transcript, choose a card count, generate a preview, and save the collection.
7. Open the collection, flip a card, and mark it **I Know This** or **Need to Review**. Sign out and back in to check the saved progress. Use **Need to Review only** to practice a subset.

To stop the local app while keeping MySQL data, run `docker compose stop`. For startup diagnostics, use `docker compose ps` and `docker compose logs --tail=60 ai api`. After changing the Gemini key, apply it with `docker compose up -d ai`.

The Gemini key belongs in the private `.env` file and is passed only to the FastAPI container. Flashcards require the selected lesson’s transcript. The AI validates that every card has distinct text and a supporting excerpt before returning the preview. Existing missed quiz questions are available under **Review missed quiz questions** on the Flashcards page.

### Feature 8 file changes

| Change | Files |
| --- | --- |
| Added student collections and review interface | `src/features/flashcards/FlashcardCollections.tsx`, `CollectionStudy.tsx`, `useCollections.ts`, `flashcards.model.ts`, `flashcards.css` |
| Added authenticated API and MySQL entities | `server/features/flashcards/flashcards.controller.ts`, `flashcards.service.ts`, `flashcards.module.ts`, `flashcard.model.ts`, `flashcard-source.ts` |
| Added canonical bundled lesson data | `server/shared/bundled-lessons.ts` |
| Added Gemini provider and validation route | `ai/shikkha_ai/providers/gemini.py`, `ai/shikkha_ai/flashcards/routes.py`, `ai/shikkha_ai/flashcards/__init__.py` |
| Updated existing wiring and setup | `src/features/study/Flashcards.tsx`, `src/app/demo-data.ts`, `server/app.module.ts`, `server/features/study/study-client.ts`, `ai/app.py`, `compose.yaml`, `.env.example`, `README.md` |

## Exam simulator and verified learning records

Students can choose syllabus topics from an available course or match topics from pasted text. The exam service saves each paper, its deadline, answers, and grades in MySQL. The server returns answer keys after submission. Signed-in students take server-graded segment quizzes, which feed readiness, the Mistake Notebook, course progress, and star awards. Course trackers distinguish verified quiz completion from playback position, which is used to resume the player.

Approved teachers can open **Class Trackers** to set syllabus weights and quiz deadlines, manage questions, publish a shared mock exam, record attendance, grade submissions, and create class challenges. Students can join a course from **My Progress**. Tutors receive anonymized reviews in **My Feedback** when a student chooses anonymity. Administrators can configure star, badge, leaderboard, and feedback rules under **Learning & Feedback Moderation**.

Weak-topic scores and video links use verified learning records. Optional AI study tips use the configured study-model provider. Google Meet attendance can be recorded by the teacher through the class tracker.

## Mistake Notebook and My Forest

Signed-in students can open **Mistake Notebook** from the dashboard. Graded
incorrect answers are saved automatically, including repeated wrong answers.
The notebook imports earlier server-graded attempts the first time it
initializes for an account. Revision checks are graded on the server. Three
consecutive correct revisions master a mistake. A later incorrect answer
returns it to Reviewing. **Export PDF** opens the browser's print dialog
with the filtered selection, where students can choose **Save as PDF**.

Approved teachers can open **Class Mistakes** for their published courses.
Reports are anonymous by default. Turning on names enables individual
notebook views for enrolled students in that course. Personal notes and
bookmarks stay private. Teacher explanation and clip edits appear on saved
copies of the question. A removed lesson's notebook entries remain readable.

**My Forest** is private to the signed-in student. It starts with an empty
landscape and earns seeds from persisted activity such as graded assessments,
completed planner sessions and checklist tasks, submitted class assignments,
and completed challenges. Its calendar uses the student's browser time zone
when the forest is first created. A daily goal requires two activities and a
weekly goal requires five active days. New growth points go to all planted
trees. Planting costs, unlocks, milestones, and the eight growth stages are
configured in `server/features/forest/forest.model.ts`.

The classroom Docker setup applies the added TypeORM tables automatically
with `DB_SYNC=true`. Deployments using `DB_SYNC=false` should apply the schema
changes for the notebook and forest entities and the nullable checklist
completion timestamp before upgrading the API.
