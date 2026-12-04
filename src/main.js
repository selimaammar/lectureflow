import "./style.css";
import { pageText } from "./pdf-text.js";
import { generateWithOpenAI } from "./generation.js";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  courses,
  courseTitles,
  clone,
  L01,
  makeDraft,
  seedNotes,
  markdown,
  quizFor,
} from "./domain";
GlobalWorkerOptions.workerSrc = workerUrl;
const app = document.querySelector("#app");
const scenario = new URLSearchParams(location.search).get("scenario") || "";
const failureRequested =
  new URLSearchParams(location.search).get("failure") === "once";
const state = {
  course: "SOEN 357",
  tab: "Lectures",
  view: "workspace",
  docs: [],
  notes: [],
  quizzes: [],
  draft: null,
  source: null,
  sourceOpen: false,
  notice: "",
  saveFeedback: null,
  error: "",
  query: "",
  aiStatus: null,
  processing: false,
  uploading: false,
  failed: false,
  failedOnce: false,
  summary: true,
  detailed: true,
  courseChoice: "SOEN 357",
  quiz: null,
  quizAnswers: {},
  quizChecked: false,
};
let activeGeneration = null;
let generation = 0,
  uploadRun = 0;
const icons = {
  book: '<path d="m3 4 9 4 9-4v16l-9-4-9 4z M12 8v8"/>',
  layers: '<path d="m3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  course: '<path d="m2 8 10-5 10 5-10 5z M5 10v7l7 4 7-4v-7"/>',
  file: '<path d="M5 2h10l5 5v15H5z M15 2v6h5 M8 12h8 M8 16h6"/>',
  plus: '<path d="M12 4v16 M4 12h16"/>',
};
const icon = (name) =>
  `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name] || icons.file}</svg>`;
const esc = (s = "") =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const button = (label, action, cls = "", attrs = "") =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${label}</button>`;
const flagCount = (d) => d.sections.filter((s) => s.flag && !s.removed).length;
function setup() {
  if (["T1", "T2", "T3", "T4", "recovery"].includes(scenario)) {
    state.docs = [{ ...clone(L01), course: "SOEN 357", category: "Lectures" }];
    if (scenario === "T2") {
      state.draft = makeDraft(L01);
      state.view = "draft";
    }
    if (scenario === "T3") {
      state.notes = seedNotes();
      state.view = "search";
    }
    if (scenario === "T4") {
      state.notes = seedNotes();
      state.draft = clone(state.notes[0]);
      state.view = "note";
    }
  }
}
function shell() {
  return `<div class="shell"><aside class="sidebar"><a class="brand" href="./" aria-label="LectureFlow home">${icon("book")}<span>LectureFlow</span></a><nav aria-label="Main navigation">${button(icon("layers") + "Course workspace", "home")}${button(icon("search") + "Search notes", "search")}</nav><hr><p class="nav-label">Courses</p><nav aria-label="Courses">${courses.map((c) => button(icon("course") + c, "course", "course-button " + (state.course === c ? "selected" : ""), `data-course="${c}" aria-current="${state.course === c ? "page" : "false"}"`)).join("")}</nav><a class="scenario-link" href="./scenarios.html">▸ Test scenarios</a></aside><div class="main"><header class="breadcrumb">My workspace <span>/</span> <strong>${esc(state.course)}</strong></header><main class="content" id="main-content"><div id="messages" aria-live="polite">${state.error ? `<div class="alert error" role="alert">${esc(state.error)}</div>` : ""}${state.notice ? `<div class="alert success" role="status">${esc(state.notice)}</div>` : ""}</div>${view()}</main><footer>Sample prototype for learning and educational purposes only. Not for commercial use or commercial testing.<span class="reconstruction">V3 · OpenAI for uploaded PDFs · session-only data · no OCR</span></footer></div></div><dialog class="modal" id="modal"></dialog>`;
}
function view() {
  if (state.view === "create") return createView();
  if (["draft", "note"].includes(state.view)) return draftView();
  if (state.view === "search") return searchView();
  if (state.view === "quiz") return quizView();
  return workspace();
}
function workspace() {
  const docs = state.docs.filter(
      (d) => d.course === state.course && d.category === state.tab,
    ),
    notes = state.notes.filter((n) => n.course === state.course),
    quizzes = state.quizzes.filter((q) => q.course === state.course);
  return `<div class="page-heading"><div><h1>${courseTitles[courses.indexOf(state.course)]}</h1><p class="muted">${state.course}</p></div><div class="actions">${state.draft ? button("Resume draft", "resume-draft", "secondary") : ""}${button(icon("plus") + "Create a draft", "create", "primary")}</div></div><div class="tabs" role="tablist" aria-label="Course categories">${["Lectures", "Exercises", "Quizzes", "Assignments"].map((t) => button(t, "tab", state.tab === t ? "active" : "", `role="tab" aria-selected="${state.tab === t}" data-tab="${t}"`)).join("")}</div><section class="workspace-section"><div class="section-heading"><h2>${state.tab}</h2>${["Exercises", "Assignments"].includes(state.tab) ? `<label class="button secondary">Add PDF<input class="file-input" id="folder-file" type="file" accept=".pdf,application/pdf"></label>` : ""}</div>${state.tab === "Quizzes" ? (quizzes.length ? quizzes.map((q) => `<div class="note-row">${icon("file")}<div><h3>${esc(q.title)}</h3><p class="muted">${q.questions.length} practice questions</p></div>${button("Open quiz", "open-quiz", "secondary", `data-id="${q.id}"`)}</div>`).join("") : empty("No quizzes yet", "Open a saved note to create practice questions.")) : docs.length ? docs.map((d) => `<div class="document-row">${icon("file")}<div><h3>${esc(d.name)}</h3><p class="muted">${d.fixture ? "Prepared study fixture" : "PDF · extracted text"}</p></div>${button("Open source", "open-document", "secondary", `data-id="${d.id}"`)}</div>`).join("") : empty(`No ${state.tab.toLowerCase()} added`, state.tab === "Lectures" ? "Choose a lecture PDF to generate your study notes." : "Add a course PDF to read it here.")}</section>${state.tab === "Lectures" ? `<section class="workspace-section"><h2>Study notes</h2>${notes.length ? notes.map(noteRow).join("") : empty("No saved notes", "Reviewed drafts you save will appear here.")}</section>` : ""}`;
}
function empty(title, desc) {
  return `<div class="empty">${icon("file")}<div><h3>${title}</h3><p class="muted">${desc}</p></div></div>`;
}
function noteRow(n) {
  return `<div class="note-row">${icon("file")}<div><h3>${esc(n.title)}</h3><p class="muted">${esc(n.course)} · ${flagCount(n) ? "Needs review" : "Reviewed"}</p></div>${button("Open note", "open-note", "secondary", `data-id="${n.id}"`)}</div>`;
}
function createView() {
  return `<div class="page-heading"><div><h1>Create a draft</h1><p class="muted">Choose your lecture and the notes you need.</p></div>${button("Back to workspace", "home", "secondary")}</div><form id="create-form" class="form-panel" novalidate><label for="course">Course</label><select id="course" name="course" ${state.processing ? "disabled" : ""}>${courses.map((c) => `<option ${state.courseChoice === c ? "selected" : ""}>${c}</option>`).join("")}</select><label for="lecture">Lecture</label><select id="lecture" name="lecture" ${state.processing ? "disabled" : ""}><option value="">Choose a lecture</option>${state.docs
    .filter((d) => d.course === state.courseChoice && d.category === "Lectures")
    .map(
      (d) =>
        `<option value="${d.id}" ${state.source?.id === d.id ? "selected" : ""}>${esc(d.name)}</option>`,
    )
    .join(
      "",
    )}</select><label for="upload">Or upload a PDF</label><input type="file" id="upload" accept=".pdf,application/pdf" ${state.processing ? "disabled" : ""}><p class="muted">Text-based PDF, up to 10,000,000 bytes. PDF text is sent to OpenAI when you generate notes. The PDF file itself stays in this browser session.</p>${state.uploading ? '<p role="status">Reading PDF…</p>' : ""}${state.source ? `<p class="source-selected">Selected: ${esc(state.source.name)}</p>` : ""}<fieldset ${state.processing ? "disabled" : ""}><legend>Output options</legend><label class="check"><input type="checkbox" name="summary" ${state.summary ? "checked" : ""}>Brief summary</label><label class="check"><input type="checkbox" name="detailed" ${state.detailed ? "checked" : ""}>Detailed notes</label></fieldset><p class="muted">${state.source?.fixture ? "Prepared example from L01. Review the draft against the source." : "OpenAI writes a brief and study notes from your PDF text. Check the result against the lecture; diagrams and scanned pages are not interpreted."}</p>${!state.source?.fixture ? `<p class="muted">${state.aiStatus === null ? "Checking AI configuration…" : state.aiStatus.configured ? `OpenAI configured · ${esc(state.aiStatus.model)}` : "OpenAI is not configured. Follow the README setup to enable generation, or try a prepared sample scenario."}</p>` : ""}${state.processing ? `<div class="alert" role="status">${state.source?.fixture ? "Preparing the sample draft…" : "OpenAI is generating your notes…"} Please wait.</div>${button("Cancel", "cancel-processing", "secondary")}` : state.failed ? `<div class="alert error" role="alert">Processing failed. Your selection is preserved. Retry or cancel to return to the form.</div><div class="actions">${button("Retry", "retry", "primary")}${button("Cancel", "cancel-processing", "secondary")}</div>` : `<button class="primary" type="submit" ${state.uploading ? "disabled" : ""}>Generate draft</button>`}</form>`;
}
function sourceHTML(source) {
  return `<h2>${esc(source.name)}</h2><p class="muted">${source.fixture ? "Prepared fictional fixture · L01, P1–P3" : source.kind === "authored" ? "Authored distractor fixture; not a claim from the lecture." : "Text extracted locally from the selected PDF. Figures and scanned text are not interpreted."}</p>${source.pages.map((p, i) => `<section id="source-p${i + 1}"><h3>${source.fixture ? "P" : "Page "}${i + 1}</h3><p class="source-text">${esc(p)}</p></section>`).join("")}`;
}
function saveFeedbackHTML() {
  const feedback = state.saveFeedback;
  if (!feedback) return "";
  const role = feedback.type === "error" ? "alert" : "status";
  return `<p id="save-feedback" class="alert ${feedback.type}" role="${role}" tabindex="-1">${esc(feedback.text)}</p>`;
}

function draftView() {
  const d = state.draft,
    saved = state.view === "note";
  return `<div class="page-heading"><div><h1>${saved ? esc(d.title) : "Review your draft"}</h1><p class="muted">${esc(d.course)} · ${d.source.fixture ? "Prepared example" : d.source.kind === "authored" ? "Authored fixture" : `OpenAI · ${esc(d.generation?.model || "generated notes")}`} · ${flagCount(d)} to review</p></div><div class="actions">${button(state.sourceOpen ? "Close source" : "View source", "toggle-source", "secondary")}${saved ? button("Export", "export", "primary") : ""}</div></div><div class="layout-two ${state.sourceOpen ? "source-visible" : ""}"><div class="editor"><p class="muted">Check each section against the lecture. Keep, edit, or remove content before saving.</p>${d.sections.map((s, i) => `<section class="section-card ${s.removed ? "removed" : ""}"><div class="section-heading"><h2>${esc(s.heading)}</h2>${s.removed ? "" : `<span class="badge">${s.flag ? "Needs review" : "Reviewed"}</span>`}</div>${s.removed ? `<p>Content removed.</p>${button("Undo", "undo", "secondary", `data-index="${i}" aria-label="Undo removal of ${esc(s.heading)}"`)}` : `<label class="sr-only" for="section-${i}">${esc(s.heading)}</label><textarea id="section-${i}" data-section="${i}" rows="${Math.min(14, Math.max(3, s.text.split("\n").length + 1, Math.ceil(s.text.length / 85)))}">${esc(s.text)}</textarea><p class="muted">Source: ${esc(s.ref)}</p><div class="actions">${button("Check source", "check-source", "text-button", `data-index="${i}"`)}${button(s.flag ? "Mark reviewed" : "Mark for review", "review", "secondary", `data-index="${i}"`)}${button("Remove", "remove", "text-button", `data-index="${i}" aria-label="Remove ${esc(s.heading)}"`)}</div>`}</section>`).join("")}<form id="save-form" class="form-panel" novalidate><label for="note-title">Note title</label><input id="note-title" required value="${esc(d.title)}" placeholder="Name your reviewed notes" ${state.saveFeedback?.field === "title" ? 'aria-invalid="true" aria-describedby="title-help save-feedback"' : 'aria-describedby="title-help"' }><p id="title-help" class="muted">1–100 characters after trimming. Saved under ${esc(d.course)} for this session.</p>${saveFeedbackHTML()}<div class="actions"><button class="primary" type="submit">${d.id ? "Save changes" : "Save note"}</button>${button("Back to workspace", "leave-editor", "secondary")}${saved ? button("Create practice quiz", "make-quiz", "secondary") : ""}</div></form></div>${state.sourceOpen ? `<aside class="source-panel" aria-label="Lecture source">${sourceHTML(d.source)}</aside>` : ""}</div>`;
}
function searchView() {
  const query = state.query.toLowerCase().trim(),
    matches = state.notes.filter(
      (n) =>
        !query ||
        query.split(/\s+/).every((q) =>
          (
            n.title +
            " " +
            n.course +
            " " +
            n.sections
              .filter((s) => !s.removed)
              .map((s) => s.text)
              .join(" ")
          )
            .toLowerCase()
            .includes(q),
        ),
    );
  return `<div class="page-heading"><div><h1>Search notes</h1><p class="muted">Find reviewed information across your courses.</p></div></div><form id="search-form" class="search-form"><label for="query">Search saved notes</label><div class="actions"><input id="query" type="search" value="${esc(state.query)}" placeholder="Search by keyword or course"><button class="primary" type="submit">Search</button>${button("Clear Search", "clear-search", "secondary")}</div></form><div class="search-results" aria-live="polite">${
    matches.length
      ? courses
          .filter((c) => matches.some((n) => n.course === c))
          .map(
            (c) =>
              `<section class="workspace-section"><h2>${c}</h2>${matches
                .filter((n) => n.course === c)
                .map(noteRow)
                .join("")}</section>`,
          )
          .join("")
      : empty("No matching notes", "Try another keyword or clear your search.")
  }</div>`;
}
function quizView() {
  const q = state.quiz,
    count = q.questions.length,
    score = q.questions.filter(
      (v, i) => state.quizAnswers[i]?.toLowerCase() === v.answer,
    ).length;
  return `<div class="page-heading"><div><h1>${esc(q.title)}</h1><p class="muted">Rule-based fill-in-the-blank practice from your saved, retained notes.</p></div>${button("Back to note", "quiz-back", "secondary")}</div>${state.quizChecked ? `<div class="alert" role="status">Score: ${score}/${count} (${Math.round((score / count) * 100)}%)</div>` : ""}<form id="quiz-form">${q.questions
    .map(
      (v, i) =>
        `<fieldset class="section-card"><legend>Question ${i + 1}</legend><p>${esc(v.prompt)}</p>${v.choices
          .map((choice) => {
            const selected = state.quizAnswers[i] === choice,
              correct = choice.toLowerCase() === v.answer;
            return `<label class="choice ${state.quizChecked ? (correct ? "correct" : selected ? "incorrect" : "") : ""}"><input type="radio" name="q${i}" value="${esc(choice)}" ${selected ? "checked" : ""} ${state.quizChecked ? "disabled" : ""}>${esc(choice)}${state.quizChecked && (correct || selected) ? `<strong>${correct ? "Correct answer" : "Incorrect"}</strong>` : ""}</label>`;
          })
          .join(
            "",
          )}${state.quizChecked ? `<p>Source evidence: ${esc(v.evidence)}</p><p class="muted">${esc(v.ref)}</p>` : ""}</fieldset>`,
    )
    .join(
      "",
    )}${state.quizChecked ? button("Retry quiz", "retry-quiz", "primary") : '<button class="primary" type="submit">Check answers</button>'}</form>`;
}
function render() {
  const focus = document.activeElement?.id;
  app.innerHTML = shell();
  bind();
  if (focus && document.getElementById(focus))
    document.getElementById(focus).focus();
}
function clearMessages() {
  state.saveFeedback = null;
  state.error = "";
  state.notice = "";
}
function announceError(msg) {
  state.error = msg;
  render();
  document
    .querySelector('[role="alert"]')
    ?.scrollIntoView({ block: "nearest" });
}
function modal(html) {
  const el = document.querySelector("#modal");
  el.innerHTML = html;
  el.showModal();
  el.querySelector("[data-close]")?.addEventListener("click", () => el.close());
}
function showSource(source) {
  modal(
    `<div class="section-heading"><h2>Lecture source</h2><button data-close>Close source</button></div>${sourceHTML(source)}`,
  );
}
function syncEditor() {
  if (!state.draft) return;
  document
    .querySelectorAll("[data-section]")
    .forEach(
      (el) =>
        (state.draft.sections[Number(el.dataset.section)].text = el.value),
    );
  const title = document.querySelector("#note-title");
  if (title) state.draft.title = title.value;
}
function navigate(view) {
  syncEditor();
  if (state.view === "create" && view !== "create") {
    generation++;
    activeGeneration?.abort();
    activeGeneration = null;
    uploadRun++;
    state.processing = false;
    state.uploading = false;
  }
  state.view = view;
  state.sourceOpen = false;
  clearMessages();
  render();
}
async function readPDF(file) {
  if (!file) return null;
  if (
    !/\.pdf$/i.test(file.name) ||
    (file.type && file.type !== "application/pdf")
  )
    throw Error("Unsupported file format. Choose a PDF.");
  if (file.size === 0)
    throw Error("This PDF is empty (0 bytes). Choose a nonempty PDF.");
  if (file.size > 10000000)
    throw Error("This PDF exceeds 10,000,000 bytes. Choose a smaller PDF.");
  const data = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-")
    throw Error("This file is not a readable PDF. Choose another PDF.");
  let pdf;
  try {
    pdf = await getDocument({
      data,
      isEvalSupported: false,
      useSystemFonts: true,
    }).promise;
    const pages = [],
      pageLayouts = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i),
        text = await page.getTextContent();
      const layout = pageText(text, page.getViewport({ scale: 1 }));
      pages.push(layout.text);
      pageLayouts.push(layout);
    }
    if (!pages.some((p) => p.trim()))
      throw Error(
        "No extractable text found. Choose a text-based PDF; OCR is not available.",
      );
    return {
      id: crypto.randomUUID(),
      name: file.name,
      pages,
      pageLayouts,
      fixture: false,
    };
  } catch (e) {
    if (e.message.startsWith("No extractable")) throw e;
    throw Error(
      "Could not read this PDF. It may be malformed or password-protected. Choose another PDF.",
    );
  } finally {
    await pdf?.destroy();
  }
}
async function upload(file, folder = false) {
  const targetCourse = folder ? state.course : state.courseChoice,
    targetCategory = folder ? state.tab : "Lectures";
  const run = ++uploadRun;
  state.uploading = true;
  clearMessages();
  render();
  try {
    const source = await readPDF(file);
    if (run !== uploadRun || !source) return;
    const doc = { ...source, course: targetCourse, category: targetCategory };
    state.docs.push(doc);
    if (!folder) state.source = doc;
    state.notice = `${source.name} is ready. ${folder ? "Open it below." : "Choose your output options and generate a draft."}`;
  } catch (e) {
    if (run === uploadRun) state.error = e.message;
  } finally {
    if (run === uploadRun) {
      state.uploading = false;
      render();
    }
  }
}
async function generate() {
  if (state.processing || state.uploading) return;
  if (!state.source)
    return announceError("Choose a lecture or upload a PDF before generating.");
  if (!state.summary && !state.detailed)
    return announceError("Select at least one output option.");
  clearMessages();
  state.processing = true;
  state.failed = false;
  const run = ++generation;
  const source = state.source;
  const controller = new AbortController();
  activeGeneration = controller;
  render();
  try {
    let draft;
    if (source.fixture) {
      await new Promise((resolve) => setTimeout(resolve, 650));
      if (run !== generation) return;
      if (failureRequested && !state.failedOnce) {
        state.failedOnce = true;
        throw new Error(
          "Simulated processing failure. Your selection is preserved.",
        );
      }
      draft = makeDraft(source, state.summary, state.detailed);
    } else {
      const result = await generateWithOpenAI(
        source,
        state.summary,
        state.detailed,
        controller.signal,
      );
      draft = {
        id: null,
        title: "",
        source: clone(source),
        sections: result.sections,
        generation: result.generation,
      };
    }
    if (run !== generation) return;
    state.draft = draft;
    state.draft.course = state.courseChoice;
    state.course = state.courseChoice;
    state.sourceOpen = false;
    state.view = "draft";
  } catch (error) {
    if (run !== generation || error.name === "AbortError") return;
    state.failed = true;
    state.error =
      error.message ||
      "Could not generate notes. Your PDF is still selected; try again.";
  } finally {
    if (run === generation) {
      state.processing = false;
      activeGeneration = null;
      render();
    }
  }
}
function showSaveFeedback(type, text, field) {
  clearMessages();
  state.saveFeedback = { type, text, field };
  render();
  const message = document.querySelector("#save-feedback");
  const target = field === "title" ? document.querySelector("#note-title") : message;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest" });
  message.scrollIntoView({ block: "nearest" });
}

function clearSaveFeedbackOnEdit() {
  if (!state.saveFeedback) return;
  state.saveFeedback = null;
  document.querySelector("#save-feedback")?.remove();
  const title = document.querySelector("#note-title");
  title.removeAttribute("aria-invalid");
  title.setAttribute("aria-describedby", "title-help");
}

function save() {
  syncEditor();
  const d = state.draft,
    title = d.title.trim();
  if (!title)
    return showSaveFeedback("error", "Enter a title to save your note.", "title");
  if (title.length > 100)
    return showSaveFeedback("error", "Shorten the title to 100 characters or fewer.", "title");
  if (!d.sections.some((s) => !s.removed && s.text.trim()))
    return showSaveFeedback("error", "Keep at least one section with text, then save again.");
  d.title = title;
  if (!d.id) d.id = crypto.randomUUID();
  const ix = state.notes.findIndex((n) => n.id === d.id);
  if (ix >= 0) state.notes[ix] = clone(d);
  else state.notes.push(clone(d));
  state.view = "note";
  showSaveFeedback("success", `Saved “${title}” under ${d.course}.`);
}
function exportNote() {
  syncEditor();
  const d = state.draft,
    saved = state.notes.find((n) => n.id === d.id);
  if (JSON.stringify(saved) !== JSON.stringify(d)) {
    announceError("Save your changes before exporting.");
    return;
  }
  if (flagCount(d)) {
    modal(
      `<h2>Review before exporting</h2><p>${flagCount(d)} section(s) still need review. Check the source and resolve each flag.</p><div class="actions"><button id="review-first" class="primary">Review First</button><button data-close>Cancel</button></div>`,
    );
    document.querySelector("#review-first").onclick = () => {
      document.querySelector("#modal").close();
      state.sourceOpen = true;
      render();
    };
    return;
  }
  modal(
    `<h2>Export notes</h2><label for="format">Format</label><select id="format"><option>Markdown (.md)</option></select><p>Simulated export — preview only. No file will be downloaded.</p><pre class="export-preview">${esc(markdown(d))}</pre><div class="actions"><button id="confirm-export" class="primary">Confirm Export</button><button data-close>Cancel</button></div>`,
  );
  document.querySelector("#confirm-export").onclick = () => {
    document.querySelector("#modal").close();
    state.notice = "Simulated export – no file downloaded";
    render();
  };
}
function makeQuiz() {
  syncEditor();
  const saved = state.notes.find((n) => n.id === state.draft.id);
  if (JSON.stringify(saved) !== JSON.stringify(state.draft))
    return announceError("Save your changes before creating a quiz.");
  const questions = quizFor(saved);
  if (!questions.length)
    return announceError(
      "Not enough usable retained content for a quiz. Keep a detailed passage of at least seven words and save.",
    );
  const id = `quiz-${saved.id}`,
    q = {
      id,
      noteId: saved.id,
      title: `${saved.title} — Practice`,
      course: saved.course,
      questions,
    };
  const ix = state.quizzes.findIndex((q) => q.id === id);
  if (ix < 0) state.quizzes.push(q);
  else state.quizzes[ix] = q;
  state.quiz = q;
  state.quizAnswers = {};
  state.quizChecked = false;
  navigate("quiz");
}
function bind() {
  document
    .querySelectorAll("[data-action]")
    .forEach((el) =>
      el.addEventListener("click", () => action(el.dataset.action, el.dataset)),
    );
  document.querySelector("#create-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    generate();
  });
  document.querySelector("#save-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    save();
  });
  document.querySelector("#search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    state.query = document.querySelector("#query").value;
    render();
  });
  document
    .querySelector("#query")
    ?.addEventListener("input", (e) => (state.query = e.target.value));
  document.querySelector("#course")?.addEventListener("change", (e) => {
    state.courseChoice = e.target.value;
    state.source = null;
    render();
  });
  document.querySelector("#lecture")?.addEventListener("change", (e) => {
    state.source = state.docs.find((d) => d.id === e.target.value) || null;
    render();
  });
  document
    .querySelector("#upload")
    ?.addEventListener("change", (e) => upload(e.target.files[0]));
  document
    .querySelector("#folder-file")
    ?.addEventListener("change", (e) => upload(e.target.files[0], true));
  document
    .querySelector('[name="summary"]')
    ?.addEventListener("change", (e) => (state.summary = e.target.checked));
  document
    .querySelector('[name="detailed"]')
    ?.addEventListener("change", (e) => (state.detailed = e.target.checked));
  document.querySelectorAll("[data-section]").forEach((el) =>
    el.addEventListener("input", (e) => {
      const s = state.draft.sections[Number(e.target.dataset.section)];
      clearSaveFeedbackOnEdit();
      s.text = e.target.value;
      s.flag = true;
      e.target.closest(".section-card").querySelector(".badge").textContent =
        "Needs review";
      e.target
        .closest(".section-card")
        .querySelector("[data-action=review]").textContent = "Mark reviewed";
    }),
  );
  document
    .querySelector("#note-title")
    ?.addEventListener("input", (e) => {
      clearSaveFeedbackOnEdit();
      state.draft.title = e.target.value;
    });
  document
    .querySelectorAll("#quiz-form input")
    .forEach((el) =>
      el.addEventListener(
        "change",
        (e) =>
          (state.quizAnswers[Number(e.target.name.slice(1))] = e.target.value),
      ),
    );
  document.querySelector("#quiz-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (Object.keys(state.quizAnswers).length < state.quiz.questions.length)
      return announceError(
        "Choose an answer for every question before checking.",
      );
    state.quizChecked = true;
    clearMessages();
    render();
  });
}
function action(a, data) {
  syncEditor();
  clearMessages();
  if (a === "home") navigate("workspace");
  if (a === "resume-draft") {
    state.course = state.draft.course;
    navigate(state.draft.id ? "note" : "draft");
  }
  if (a === "course") {
    state.course = data.course;
    state.tab = "Lectures";
    navigate("workspace");
  }
  if (a === "search") navigate("search");
  if (a === "create") {
    state.courseChoice = state.course;
    state.source = null;
    state.failed = false;
    navigate("create");
  }
  if (a === "tab") {
    state.tab = data.tab;
    render();
  }
  if (a === "open-document")
    showSource(state.docs.find((d) => d.id === data.id));
  if (a === "retry") generate();
  if (a === "cancel-processing") {
    generation++;
    activeGeneration?.abort();
    activeGeneration = null;
    state.processing = false;
    state.failed = false;
    state.notice = "Processing cancelled. Your selection is preserved.";
    render();
  }
  if (a === "toggle-source" || a === "check-source") {
    state.sourceOpen = a === "check-source" || !state.sourceOpen;
    render();
  }
  if (a === "remove" || a === "undo") {
    state.draft.sections[Number(data.index)].removed = a === "remove";
    state.notice =
      a === "remove"
        ? "Section removed. You can undo this action."
        : "Section restored.";
    render();
  }
  if (a === "review") {
    const s = state.draft.sections[Number(data.index)];
    s.flag = !s.flag;
    render();
  }
  if (a === "open-note") {
    state.draft = clone(state.notes.find((n) => n.id === data.id));
    state.course = state.draft.course;
    navigate("note");
    if (state.query) {
      const tokens = state.query.toLowerCase().trim().split(/\s+/);
      const index = state.draft.sections.findIndex(
        (s) =>
          !s.removed &&
          tokens.every((t) =>
            (s.heading + " " + s.text).toLowerCase().includes(t),
          ),
      );
      if (index >= 0)
        document
          .querySelector("#section-" + index)
          ?.scrollIntoView({ block: "center" });
    }
  }
  if (a === "clear-search") {
    state.query = "";
    render();
    document.querySelector("#query").focus();
  }
  if (a === "export") exportNote();
  if (a === "make-quiz") makeQuiz();
  if (a === "quiz-back") {
    state.draft = clone(state.notes.find((n) => n.id === state.quiz.noteId));
    navigate("note");
  }
  if (a === "retry-quiz") {
    state.quizAnswers = {};
    state.quizChecked = false;
    render();
  }
  if (a === "open-quiz") {
    state.quiz = state.quizzes.find((q) => q.id === data.id);
    state.quizAnswers = {};
    state.quizChecked = false;
    navigate("quiz");
  }
  if (a === "leave-editor") {
    const saved = state.notes.find((n) => n.id === state.draft.id);
    if (JSON.stringify(saved) !== JSON.stringify(state.draft)) {
      modal(
        '<h2>Leave this draft?</h2><p>Your current edits will stay available during this session. Save them before refreshing.</p><div class="actions"><button id="leave-confirm" class="primary">Keep draft and leave</button><button data-close>Continue editing</button></div>',
      );
      document.querySelector("#leave-confirm").onclick = () =>
        navigate("workspace");
    } else navigate("workspace");
  }
}
setup();
render();

fetch("./api/status")
  .then((response) => (response.ok ? response.json() : Promise.reject()))
  .then((status) => {
    state.aiStatus = status;
    if (state.view === "create") render();
  })
  .catch(() => {
    state.aiStatus = { configured: false };
    if (state.view === "create") render();
  });
