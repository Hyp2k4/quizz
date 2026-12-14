# Monkey Quizzes

This project is bootstrapped with create-next-app (Next.js).
PDF Worksheet Import
Quiz builder supports importing PDF files via Gemini to split multiple-choice and open-ended items, pull out options and answers, and keep relevant illustrations.
Limits: Up to 14 MB and 30 pages per PDF.
Storage: Cropped illustrations go into Firebase Storage under quiz_imports/{userId}/. Make sure authenticated users can only write JPEGs under 10 MB into their own folder.
Setup: Set GEMINI_API_KEY on the server (e.g., .env.local).
Heads-up: OCR and model extraction aren't always exact—double-check questions and answers before saving.
Add this block inside your existing Firebase Storage rules without overwriting unrelated rules:
match /quiz_imports/{userId}/{imageId} {
  allow read: if request.auth != null;
  allow write: if request.auth != null
    && request.auth.uid == userId
    && request.resource.size < 10 * 1024 * 1024
    && request.resource.contentType == 'image/jpeg';
}
AI Answer Checks
Use Check all with AI in the quiz builder to run checks on complete questions (question text + proposed answer, plus choices for choice questions). Questions missing required fields are skipped and listed in the report.
Runs in batches and retries temporary Gemini overload errors.
Displays results next to each question. If a batch fails, clicking again picks up where it left off on unchecked questions.
Lets you apply suggested answers to your draft.
Only sends data to Gemini when you click the button. Always review suggestions before saving.
Requires GEMINI_API_KEY as a server-side env var both locally and in production.
AI Chat Quota
Signed-in users get 10 free questions per calendar month. After that, each question costs 100 Monkoins.
Failed Gemini calls don't deduct free quota or coins.
Monthly AI quotas, AI enablement, and AI free-monthly limits are stored in MongoDB; Monkoins balances and charges are also stored in MongoDB.
Runtime requires Node.js 22.x for the Firebase Admin SDK.
Required Server Env Vars
Set these in .env.local and on your hosting provider—never commit or expose them:
FIREBASE_SERVICE_ACCOUNT_JSON: Raw JSON string of your Firebase service account key.
GEMINI_API_KEY: Server-side Gemini API key.
MONGODB_URI: Server-only MongoDB connection string.
MONGODB_DB_NAME: Optional database name (defaults to quizz).
Remember to deploy the updated firestore.rules so clients cannot access ai_chat_quotas directly.
Deploy the updated firestore.rules after changing review moderation; only admin-approved reviews appear on the home page.
Monkoins
Balances, quiz rewards, AI chat charges, promo codes, and redemptions use MongoDB. The Monkoins support-item shop has been removed. Legacy Firestore snowyCoins values imported into MongoDB's users collection are copied into a wallet the first time that account requests its balance. Wallet updates use atomic single-document writes and do not require MongoDB multi-document transactions. Firebase Auth remains the sign-in provider; server operations verify Firebase ID tokens with Firebase Admin.
The `/shop` page can generate VietQR transfer images for Monkoin top-up packages. Set `NEXT_PUBLIC_VIETQR_BANK_ID`, `NEXT_PUBLIC_VIETQR_ACCOUNT_NO`, and `NEXT_PUBLIC_VIETQR_ACCOUNT_NAME` in `.env.local` and the hosting provider; these identify the receiving bank account and are public. VietQR image generation is free, but transfer verification and crediting Monkoins are manual until a payment webhook/provider is integrated.
Signed-in customers can submit a payment request from `/shop` with the selected package and transfer reference. Admins review requests in Admin Dashboard → Payment requests and must verify the transfer in their bank before approving. Approval creates a one-time voucher for that customer and sends it through the in-app gift notification; the customer redeems it to receive Monkoins. This workflow does not confirm bank transfers automatically.
Admins can create shared codes with a redemption cap or personal gift codes from the Admin Dashboard. Personal gifts and payment vouchers appear as in-app notifications. Users redeem codes from the notification or enter them in the account menu. Payment vouchers are restricted to the intended user and can only be redeemed once. Deploy the updated firestore.rules to deny client-side updates to the legacy snowyCoins field.
Essay Responses
Open-ended questions still accept answers and show a model answer, but they are not auto-graded and do not affect quiz scores, rankings, or Monkoins rewards.
Shared Study Rooms
Class owners can open two room types from the Classroom page:
Group quiz room: Pick a public quiz. For each question, the host selects an active participant to answer while everyone else follows along. Only the chosen participant can pick or submit an answer; the host controls question navigation and revealing answers. Includes voice and text chat.
Group voice room: Standalone voice + text chat without a quiz.
Any signed-in user with the link can join a room.
Presence, Invites & Membership
Signed-in users broadcast classroom-scoped activity while active in the app.
Class members can view who is online and what quiz they're on via the Classroom activity dialog, and send in-app invites to an open room.
Class owners can kick/remove members; members can leave a class on their own.
Voice Setup (LiveKit)
Voice uses LiveKit as an SFU so each participant publishes a single audio stream rather than opening peer meshes to everyone.
Deploy the updated firestore.rules before enabling shared rooms, and set these server-only env vars from your LiveKit Cloud project:
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-api-key
LIVEKIT_API_SECRET=your-api-secret
Do not prefix these with NEXT_PUBLIC_ or check them into git. Room-scoped tokens are short-lived and issued only after verifying Firebase auth and room access. Browser microphone access requires HTTPS (or localhost).
Getting Started
Run the dev server:
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
Open http://localhost:3000 in your browser.
Edit app/page.tsx to start changing the page—changes reload automatically in dev mode.
This template uses next/font to load and optimize Geist.
Learn More
Next.js Documentation
Learn Next.js
Next.js GitHub Repository
Deploy on Vercel
Deploy with the Vercel Platform or see the Next.js deployment docs for more options.