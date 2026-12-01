import { prepareStudySource } from "./source-text.js";

export async function generateWithOpenAI(source, summary, detailed, signal) {
  if (
    source.pages.length > 200 ||
    source.pages.reduce((sum, text) => sum + text.length, 0) > 120000
  ) {
    throw new Error(
      "This lecture has too much text for one request. Split it into smaller PDFs and try again; no pages have been sent or skipped.",
    );
  }
  const response = await fetch("./api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      name: source.name,
      pages: source.pages,
      outline: prepareStudySource(source),
      summary,
      detailed,
    }),
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error(
      "The AI service is unavailable. Start the app with npm run dev or npm run preview, then retry.",
    );
  }
  if (!response.ok)
    throw new Error(
      result.error ||
        "AI generation failed. Your PDF is still selected; try again.",
    );
  if (!Array.isArray(result.sections) || !result.sections.length) {
    throw new Error(
      "The AI service returned no notes. Your PDF is still selected; try again.",
    );
  }
  return result;
}
