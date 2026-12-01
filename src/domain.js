import fixtures from "./fixtures.json";
export const courses = ["SOEN 357", "SOEN 363", "ENGR 371"];
export const courseTitles = [
  "User Interface Design",
  "Database Systems",
  "Probability and Statistics",
];
export const clone = (x) => structuredClone(x);
export const L01 = {
  id: "L01",
  name: "L01 — Feedback on Interface",
  fixture: true,
  pages: Object.values(fixtures.source.paragraphs),
};
export const corrected = fixtures.notes[0].points[1].text;
export function makeDraft(source, summary = true, detailed = true) {
  const sections = [];
  if (source.fixture) {
    if (summary)
      sections.push({
        id: "summary",
        heading: "Brief summary",
        text: fixtures.draft.summary,
        ref: "L01, P1–P3",
        flag: false,
      });
    if (detailed)
      fixtures.draft.points.forEach((p, i) =>
        sections.push({
          id: p.id,
          heading: [
            "Processing feedback",
            "Upload success confirmation",
            "Error recovery",
          ][i],
          text: p.text,
          ref: p.source,
          flag: !!p.flagged,
        }),
      );
    sections.push({
      id: "S01",
      heading: "Suggested addition",
      text: fixtures.draft.suggestions[0].text,
      ref: "Supplementary suggestion · not lecture evidence",
      flag: true,
    });
  } else {
    const passages = source.pages
      .map((text, i) => ({ text, ref: `${source.name}, page ${i + 1}` }))
      .filter((p) => p.text.trim());
    if (summary)
      sections.push({
        id: "summary",
        heading: "Brief excerpt",
        text: passages[0].text.slice(0, 700),
        ref: passages[0].ref,
        flag: true,
      });
    if (detailed)
      passages
        .slice(0, 8)
        .forEach((p, i) =>
          sections.push({
            id: `p${i}`,
            heading: `Source excerpt ${i + 1}`,
            text: p.text.slice(0, 1600),
            ref: p.ref,
            flag: true,
          }),
        );
  }
  return {
    id: null,
    course: "SOEN 357",
    title: "",
    source: clone(source),
    sections,
  };
}
export function seedNotes() {
  return fixtures.notes.map((n) => ({
    id: n.id,
    course: n.course,
    title: n.title,
    source:
      n.id === "N02"
        ? {
            id: "N02-source",
            name: "Authored distractor note (N02)",
            kind: "authored",
            pages: [n.summary, ...n.points.map((p) => p.text)],
          }
        : clone(L01),
    sections: [
      {
        id: "summary",
        heading: "Brief summary",
        text: n.summary,
        ref: n.references.join("; "),
        flag: false,
      },
      ...n.points.map((p, i) => ({
        id: p.id,
        heading:
          p.id === "P2"
            ? "Upload success confirmation"
            : `Detailed note ${i + 1}`,
        text: p.text,
        ref: p.source || "Authored distractor fixture",
        flag: false,
      })),
    ],
  }));
}
export function markdown(note) {
  const kept = note.sections.filter((s) => !s.removed);
  return (
    `# ${note.title}\n\nCourse: ${note.course}\n\n` +
    kept
      .map((s) => `## ${s.heading}\n\n${s.text}\n\nSource: ${s.ref}`)
      .join("\n\n") +
    "\n\n## References\n\n" +
    [...new Set(kept.map((s) => s.ref).filter(Boolean))]
      .map((r) => `- ${r}`)
      .join("\n") +
    "\n"
  );
}
export function quizFor(note) {
  return note.sections
    .filter(
      (s) =>
        !s.removed &&
        s.id !== "S01" &&
        s.id !== "summary" &&
        s.text.split(/\s+/).length >= 7,
    )
    .slice(0, 5)
    .map((s) => {
      const word = s.text.match(/\b[a-zA-Z]{6,}\b/)?.[0];
      return word
        ? {
            prompt: s.text.replace(word, "________"),
            answer: word.toLowerCase(),
            evidence: s.text,
            ref: s.ref,
            choices: [word, "unrelated", "unknown"].sort(),
          }
        : null;
    })
    .filter(Boolean);
}
