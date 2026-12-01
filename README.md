# LectureFlow

SOEN357 Phase 3 prototype. V2 uses OpenAI to turn lecture PDFs into a short summary and organized study notes. It builds on the V1 reconstruction of Figma Output C.

## Run

Requires Node.js 22.12+ and an OpenAI API key with available API credits.

```sh
git clone --branch v2 https://github.com/selimaammar/lectureflow.git
cd lectureflow
npm ci
```

Copy `.env.example` to `.env` and set `OPENAI_API_KEY` to your key. Keep `.env` private; it is excluded from Git. `OPENAI_MODEL` selects the model (default: `gpt-6.1-terra`). You can also set these as server environment variables.

```sh
npm run dev
```

Open http://localhost:3000. Restart the server after changing `.env`.

## Use

1. Click **Create a draft**, choose a course, upload a text-based PDF (up to 10 MB), select your outputs, and **Generate draft**. The extracted text is sent to OpenAI.
2. **View source**, check and edit the notes, **Mark reviewed**, enter a title, and **Save note**.
3. Use **Search notes**, **Export** for a Markdown preview, or **Create practice quiz**.

Prepared examples at http://localhost:3000/scenarios.html work without an API key and do not call OpenAI.

Save changes before exporting or making a quiz. Export requires all retained sections reviewed. Refreshing resets your work. No OCR; quizzes are rule-based and export is preview-only. AI output still needs source review.

To run a built copy: `npm run build`, then `npm run preview`. The API needs this server; opening `dist/` with a static file server is insufficient. This is a local study prototype with no public deployment or user authentication.

V1 is preserved on `main` and `v1`; V2 is on `v2`.
