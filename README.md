This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Import PDF worksheets

The quiz builder can send a PDF to Gemini to classify multiple-choice and open-ended questions, extract options and answers, and preserve relevant illustrations. Add `GEMINI_API_KEY` to `.env.local` on the server. Illustration crops are uploaded to Firebase Storage under `quiz_imports/{userId}/`, so the Storage rules must allow authenticated users to write JPEG files only to their own folder.

The importer accepts PDFs up to 14 MB and 30 pages. It sends the PDF to Google's Gemini API and stores detected illustration crops in Firebase Storage; review generated questions and answers before saving because OCR/AI extraction can make mistakes.

Add this match block inside the existing Firebase Storage rules (do not replace unrelated rules):

```text
match /quiz_imports/{userId}/{imageId} {
  allow read: if request.auth != null;
  allow write: if request.auth != null
    && request.auth.uid == userId
    && request.resource.size < 10 * 1024 * 1024
    && request.resource.contentType == 'image/jpeg';
}
```

## AI answer checks

In the quiz builder, use **Check all with AI** to check every question that has enough information: question text and a proposed answer, plus choices for choice questions. Incomplete questions are skipped and reported. The builder checks questions in batches, retries temporary Gemini overloads, and shows each result beside its question; if a batch still fails, a later click resumes the questions without results. Suggested answers can be applied to the draft. Question and answer text is sent to Gemini only when the button is clicked; review AI suggestions before saving. Configure `GEMINI_API_KEY` as a server-side environment variable in local development and on the deployment host.

## AI chat quota

The AI chat provides 10 free questions per signed-in user each calendar month. Further questions cost 100 Snowy Coins each. Failed Gemini requests do not consume a free question or coins. The quota and coin deduction use Firebase Admin transactions; deploy the updated `firestore.rules` to block client access to `ai_chat_quotas`.

The server requires Node.js 22.x for the Firebase Admin SDK. Configure `FIREBASE_SERVICE_ACCOUNT_JSON` as a server-only environment variable in `.env.local` and on the deployment host. Its value must be the JSON contents of a Firebase service-account key for this project. Never commit or share this private key. `GEMINI_API_KEY` must also be set on the server.

## Shared study rooms

Class owners can create two separate room types from the Classroom page:

- **Group quiz room:** select a public quiz. For each question, the host can choose an active room participant to answer; only that person can select or submit an answer, and the room follows along. The host still controls question navigation and answer reveal. Participants can also use voice and text chat.
- **Group voice room:** an independent voice chat with text chat; no quiz is selected.

Room links are accessible to anyone who has the link and signs in.

Signed-in users publish classroom-scoped activity while using the app. Class members can see active users and their current quiz in the Classroom activity dialog, then send an in-app invitation to an open room. Class owners can remove members, and members can leave a class themselves.

Deploy the updated `firestore.rules` before using shared rooms. Voice uses LiveKit as an SFU, so participants publish one audio stream instead of connecting to every other participant. Configure these server-only variables from a LiveKit Cloud project:

```text
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-api-key
LIVEKIT_API_SECRET=your-api-secret
```

Do not prefix these values with `NEXT_PUBLIC_` or commit them. The app issues short-lived, room-scoped LiveKit tokens only after validating the signed-in Firebase user and access to the study room. Microphone access requires HTTPS (or localhost).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
