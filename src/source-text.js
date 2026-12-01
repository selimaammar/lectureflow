/* Optional source preparation for a model request. This is not a generator or
 * fallback summary: raw source pages must accompany this heuristic outline. */

const words = (text) =>
  String(text).match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || [];
function repairHyphenation(text) {
  return String(text)
    .replace(/([\p{L}]+)\u00ad\s*([\p{Ll}]+)/gu, "$1$2")
    .replace(/([\p{L}]+)-\s+([\p{Ll}]+)/gu, (_, left, right) => {
      // A short non-word fragment is strong evidence of a broken word. Other
      // cases are ambiguous: preserve the hyphen in well-known/evidence-based,
      // rather than silently changing compounds or negative prefixes.
      const shortFragment =
        left.length <= 2 &&
        !/^(?:a|i|an|as|at|be|by|do|go|he|if|in|is|it|me|my|no|of|on|or|so|to|up|us|we)$/i.test(
          left,
        );
      return left + (shortFragment ? "" : "-") + right;
    });
}
const tidy = (text) =>
  repairHyphenation(String(text || ""))
    .replace(/\u00ad/g, "")
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[ \u00a0]+/g, " ")
    .trim();
const signature = (text) =>
  tidy(text)
    .toLowerCase()
    .replace(/\d+/g, "#")
    .replace(/[^\p{L}\p{N}#]+/gu, " ")
    .trim();
const counter = /(?:\bpage\s*)?\d{1,5}\s*(?:\/|\bof\b)\s*\d{1,5}\s*$/i;
const metadataWords =
  /\b(?:department|faculty|university|college|instructor|professor|copyright|all rights reserved|semester|academic year)\b/i;
const season = /\b(?:fall|autumn|winter|spring|summer)\s+20\d{2}\b/i;
const bulletStart = /^\s*(?:[•●▪◦\-*–—]|\d+[.)])\s+/;
const terminal = /[.!?;:]\s*$/;

function stripCounter(text) {
  return text
    .replace(counter, "")
    .replace(/^\s*(?:page\s*)?\d+\s*$/i, "")
    .trim();
}

function metadataOnly(text, pageIndex = -1) {
  const t = tidy(text),
    n = words(t).length;
  if (!t || /^\d+(?:\s*[/–-]\s*\d+)?$/.test(t)) return true;
  if (
    /^(?:©|copyright|all rights reserved|https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z])/i.test(
      t,
    )
  )
    return true;
  if (
    /^(?:thank you|questions|references|bibliography|contents|agenda)[!?.:]?$/i.test(
      t,
    )
  )
    return true;
  if (season.test(t) && n < 10) return true;
  if (
    metadataWords.test(t) &&
    n < 28 &&
    !/[.!?].*\p{L}/u.test(t) &&
    !/\b(?:is|are|means|causes?|requires?|must|should|can|cannot|not|because)\b/i.test(
      t,
    )
  )
    return true;
  if (
    pageIndex === 0 &&
    n < 38 &&
    season.test(t) &&
    /\b[A-Z]{2,8}\s*\d{2,5}\b/.test(t)
  )
    return true;
  return false;
}

// Strip a repeated suffix only when page-number/affiliation evidence makes it
// look like a running footer. Repeated conclusions are not removed by default.
function sharedFooter(pages) {
  const tails = pages.map((text) => ({
    text: tidy(text),
    tokens: words(stripCounter(tidy(text))),
  }));
  let best = [];
  for (let i = 0; i < tails.length; i++)
    for (let j = i + 1; j < tails.length; j++) {
      const a = tails[i],
        b = tails[j];
      if (
        !(counter.test(a.text) && counter.test(b.text)) &&
        !(
          metadataWords.test(a.text.slice(-240)) &&
          metadataWords.test(b.text.slice(-240))
        )
      )
        continue;
      let count = 0;
      while (
        count < Math.min(a.tokens.length, b.tokens.length, 40) &&
        a.tokens.at(-count - 1).toLowerCase() ===
          b.tokens.at(-count - 1).toLowerCase()
      )
        count++;
      const candidate = a.tokens.slice(-count);
      // A counter alone does not make a repeated conclusion boilerplate. Without
      // positional evidence, require an explicit affiliation/copyright cue.
      if (
        count >= 4 &&
        count > best.length &&
        metadataWords.test(candidate.join(" "))
      )
        best = candidate;
    }
  return best;
}

function withoutFooter(text, footer) {
  let t = stripCounter(text);
  if (footer.length) {
    const pattern = footer
      .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("[\\s\\W_]+");
    t = t.replace(new RegExp(pattern + "\\s*$", "iu"), "").trim();
  }
  return t;
}

function runningMargins(source) {
  const occurrences = new Map();
  (source.pageLayouts || []).forEach((layout, page) => {
    if (!layout?.height) return;
    for (const line of layout.lines || []) {
      if (!(line.y < layout.height * 0.075 || line.y > layout.height * 0.88))
        continue;
      const key = signature(stripCounter(line.text));
      if (key.length < 4) continue;
      const entry = occurrences.get(key) || new Set();
      entry.add(page);
      occurrences.set(key, entry);
    }
  });
  return new Set(
    [...occurrences].filter(([, pages]) => pages.size >= 2).map(([key]) => key),
  );
}

function cleanedLines(source, page, footer, margins) {
  const layout = source.pageLayouts?.[page];
  const raw = layout?.lines?.length
    ? layout.lines
    : String(source.pages[page] || "")
        .split(/\r?\n/)
        .map((text) => ({ text }));
  const result = [];
  for (const line of raw) {
    const isMargin =
      layout?.height &&
      (line.y < layout.height * 0.075 || line.y > layout.height * 0.88);
    if (isMargin && margins.has(signature(stripCounter(line.text)))) continue;
    let text = withoutFooter(line.text, footer);
    if (metadataOnly(text, page)) continue;
    const parts = (line.parts || [])
      .map((part) => ({ ...part, text: tidy(part.text) }))
      .filter((part) => part.text);
    if (parts.length === 1) parts[0].text = tidy(text);
    result.push({ ...line, text: text.replace(/\u00ad/g, "").trim(), parts });
  }
  return result;
}

function joined(a, b) {
  if (!a) return b;
  return tidy(a + (/\p{L}-$/u.test(a) && /^\p{Ll}/u.test(b) ? "\n" : " ") + b);
}

function tableAt(lines, start) {
  const header = lines[start];
  const parts =
    header.parts?.length >= 2
      ? header.parts
      : header.text
          .split(/\t+| {3,}/)
          .filter(Boolean)
          .map((text, i) => ({ text, x: i * 200 }));
  if (
    parts.length < 2 ||
    parts.length > 6 ||
    parts.some((p) => words(p.text).length > 10 || /[.!?]$/.test(p.text))
  )
    return null;
  // Require evidence from at least one following aligned multi-cell row. This
  // prevents a single broad gap between unrelated text blocks becoming a table.
  const nextRows = lines.slice(start + 1, start + 5);
  if (
    !nextRows.some(
      (line) => (line.parts?.length || line.text.split(/\t+/).length) >= 2,
    )
  )
    return null;
  const columns = parts.map((part) => part.x);
  const rows = [];
  let consumed = 1;
  let lastY = header.y;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    let pieces = line.parts?.length
      ? line.parts
      : line.text
          .split(/\t+/)
          .map((text, col) => ({ text, x: columns[col] ?? columns.at(-1) }));
    if (
      line.y !== undefined &&
      lastY !== undefined &&
      line.y - lastY > Math.max(55, (line.height || 12) * 4.5)
    )
      break;
    const cells = Array(columns.length).fill("");
    let aligned = true;
    for (const piece of pieces) {
      const distances = columns.map((x) => Math.abs(piece.x - x));
      const col = distances.indexOf(Math.min(...distances));
      if (distances[col] > Math.max(25, (line.height || 12) * 2.2)) {
        aligned = false;
        break;
      }
      cells[col] = joined(cells[col], piece.text);
    }
    if (!aligned) break;
    if (cells[0]) {
      // A full-width paragraph under a table is not a one-cell table row.
      if (cells.slice(1).every((cell) => !cell) && words(cells[0]).length > 12)
        break;
      rows.push(cells);
    } else if (rows.length) {
      cells.forEach((cell, col) => {
        if (cell) rows.at(-1)[col] = joined(rows.at(-1)[col], cell);
      });
    } else break;
    lastY = line.y;
    consumed++;
  }
  const complete = rows.filter((row) => row[0] && row.slice(1).some(Boolean));
  if (!complete.length || complete.length !== rows.length) return null;
  return { headers: parts.map((p) => tidy(p.text)), rows: complete, consumed };
}

function isHeading(line, following) {
  const text = tidy(line.text);
  if (
    !(
      words(text).length > 0 &&
      words(text).length <= 11 &&
      text.length <= 110 &&
      !/[.!?,;]$/.test(text) &&
      !bulletStart.test(text) &&
      !(line.parts?.length > 1)
    )
  )
    return false;
  // A wrapped subject or half of a qualified claim must not become a heading.
  if (following && /^\p{Ll}/u.test(tidy(following.text))) return false;
  if (
    line.height &&
    following?.height &&
    line.height >= following.height * 1.12
  )
    return true;
  if (
    /[,;]/.test(text) ||
    /\b(?:is|are|was|were|has|have|does|do|may|might|can|cannot|must|should|requires?|means|uses?|obtains?|depends?|produces?|converts?)\b/i.test(
      text,
    )
  )
    return false;
  return true;
}

function wordChunks(text, maximum = 85) {
  const tokens = tidy(text).split(/\s+/),
    chunks = [];
  while (tokens.length > maximum) {
    let cut = maximum;
    for (let i = maximum; i >= Math.floor(maximum * 0.65); i--)
      if (/[,;:]$/.test(tokens[i - 1])) {
        cut = i;
        break;
      }
    while (
      cut > 1 &&
      /^(?:not|no|only|unless|because|if|may|might|must|should|cannot|does|do|is|are)$/i.test(
        tokens[cut - 1],
      )
    )
      cut--;
    chunks.push(tokens.splice(0, cut).join(" "));
  }
  if (tokens.length) chunks.push(tokens.join(" "));
  return chunks;
}

function readableBullets(paragraphs) {
  return paragraphs
    .flatMap((paragraph) =>
      wordChunks(paragraph).map(
        (chunk, i) => `• ${i ? "(continued) " : ""}${chunk}`,
      ),
    )
    .join("\n\n");
}

function useful(text) {
  const n = words(text).length;
  if (n < 3 || metadataOnly(text)) return false;
  // Short headings and author names are not standalone study content.
  const predicate =
    /\b(?:is|are|means|can|cannot|may|must|should|because|requires?|reduces?|increases?|converts?|produces?|depends?|contains?)\b/i.test(
      text,
    );
  return predicate || n >= 14 || (n >= 6 && /[.!?;:]$/.test(text));
}

function proseGroups(lines) {
  // For clearly sentence-like side-by-side columns, read each column top-down.
  // Short aligned cell labels remain row-major for table recognition above.
  const groups = [];
  let ordinary = [];
  for (let i = 0; i < lines.length; ) {
    const run = [];
    while (i + run.length < lines.length) {
      const line = lines[i + run.length];
      if (
        !(
          line.parts?.length === 2 &&
          line.parts.every((p) => words(p.text).length >= 7)
        )
      )
        break;
      run.push(line);
    }
    if (run.length >= 3) {
      if (ordinary.length) groups.push(ordinary);
      ordinary = [];
      groups.push(
        ...[0, 1].map((col) => run.map((line) => line.parts[col].text)),
      );
      i += run.length;
    } else {
      ordinary.push(lines[i].text);
      i++;
    }
  }
  if (ordinary.length) groups.push(ordinary);
  return groups;
}

function pageOutline(lines, page) {
  const sections = [];
  let heading = "",
    pending = [];
  function flush() {
    if (!pending.length) return;
    const groups = proseGroups(pending);
    const paragraphs = [];
    for (const group of groups) {
      let paragraph = "";
      for (const raw of group) {
        const text = tidy(raw.replace(bulletStart, ""));
        if (!text) continue;
        if (paragraph && (bulletStart.test(raw) || terminal.test(paragraph))) {
          if (useful(paragraph)) paragraphs.push(paragraph);
          paragraph = text;
        } else paragraph = joined(paragraph, text);
      }
      if (useful(paragraph)) paragraphs.push(paragraph);
    }
    pending = [];
    if (!paragraphs.length) return;
    const title = heading || `Study points — page ${page + 1}`;
    // Keep every complete passage; only presentation is chunked, never truncated.
    sections.push({
      heading: title,
      text: readableBullets(paragraphs),
      page: page + 1,
    });
  }
  for (let i = 0; i < lines.length; ) {
    const table = tableAt(lines, i);
    if (table) {
      flush();
      const title = heading || `Table study notes — page ${page + 1}`;
      const notes = table.rows.map(
        (row) =>
          `${row[0]} — ${row
            .slice(1)
            .map((cell, col) =>
              cell ? `${table.headers[col + 1]}: ${tidy(cell)}` : "",
            )
            .filter(Boolean)
            .join(" ")}`,
      );
      sections.push({
        heading: title,
        text: readableBullets(notes),
        page: page + 1,
      });
      i += table.consumed;
      continue;
    }
    if (i + 1 < lines.length && isHeading(lines[i], lines[i + 1])) {
      flush();
      heading = tidy(lines[i].text);
      i++;
      continue;
    }
    pending.push(lines[i]);
    i++;
  }
  flush();
  return sections;
}

/**
 * Optional model-input outline, with physical 1-based source page numbers.
 * Returns [] for cover/empty/metadata-only input. The model receives the original
 * pages too and decides whether there is enough content to generate study notes.
 */
export function prepareStudySource(source) {
  if (!source || !Array.isArray(source.pages) || !source.pages.length)
    return [];
  const footer = sharedFooter(source.pages),
    margins = runningMargins(source);
  const outline = [];
  source.pages.forEach((_, page) => {
    const lines = cleanedLines(source, page, footer, margins);
    outline.push(...pageOutline(lines, page));
  });
  return outline;
}
