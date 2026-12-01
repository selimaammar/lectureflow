# LectureFlow

SOEN357 Phase 3 prototype for creating and reviewing lecture notes. V1 is a reconstruction of Figma Output C; the original runnable source was unavailable.

## Run

Requires Node.js 22.12+ and npm.

```sh
git clone https://github.com/selimaammar/lectureflow.git
cd lectureflow
npm ci
npm run dev
```

Open http://localhost:3000.

## Use

1. Click **Create a draft**, choose a course, upload a text-based PDF (up to 10 MB), select your outputs, and click **Generate draft**.
2. Use **View source** to check the draft. Edit or remove content, **Mark reviewed** on the sections you keep, enter a title, and **Save note**.
3. Use **Search notes** to find saved work. Choose **Export** for a Markdown preview or **Create practice quiz** to practise.

For prepared examples, open http://localhost:3000/scenarios.html. A sample PDF is included there.

Save changes before exporting or creating a quiz. Export requires every retained section to be reviewed. Refreshing or opening a scenario resets your work. Samples are fictional; uploaded PDFs produce excerpts without live AI or OCR. Export previews Markdown and does not download a file.

To check a production build: `npm run build`, then `npm run preview`.
