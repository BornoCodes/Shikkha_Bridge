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
