# LectureFlow

SOEN357 Phase 3 prototype. V3 adds visible Save confirmation and title errors beside the Save button. OpenAI turns lecture PDFs into a short summary and organized study notes.

## Run

Requires Node.js 22.12+ and an OpenAI API key with available API credits.

```sh
git clone --branch v3 https://github.com/selimaammar/lectureflow.git
cd lectureflow
npm ci
```

Copy `.env.example` to `.env` and set `OPENAI_API_KEY` to your key. Keep `.env` private; it is excluded from Git. `OPENAI_MODEL` selects the model (default: `gpt-6-luna`). You can also set these as server environment variables.

```sh
npm run dev
```

Open http://localhost:3000. Restart the server after changing `.env`.

## Use

1. Click **Create a draft**, choose a course, upload a text-based PDF (up to 10 MB), select your outputs, and **Generate draft**. The extracted text is sent to OpenAI.
2. **View source**, check and edit the notes, **Mark reviewed**, enter a title, and **Save note**. A message beside Save confirms success or explains what to fix.
3. Use **Search notes**, **Export** for a Markdown preview, or **Create practice quiz**.

Prepared examples at http://localhost:3000/scenarios.html work without an API key and do not call OpenAI.

Saving keeps notes only in the current browser session. Refreshing resets your work. Save changes before exporting or making a quiz. Export requires all retained sections reviewed. No OCR; quizzes are rule-based and export is preview-only. AI output still needs source review.

To run a built copy: `npm run build`, then `npm run preview`. The API needs this server; opening `dist/` with a static file server is insufficient. This is a local study prototype with no public deployment or user authentication.

V1 is preserved on `main` and `v1`; V2 is on `v2`; this version is on `v3`.
