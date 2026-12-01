/* Layout-preserving PDF.js text extraction. This reads existing PDF text;
 * it performs no OCR and does not interpret the document's subject matter. */

const number = (value, fallback = 0) =>
  Number.isFinite(value) ? value : fallback;

function viewportPoint(viewport, x, y) {
  if (typeof viewport?.convertToViewportPoint === "function") {
    return viewport.convertToViewportPoint(x, y);
  }
  const t = viewport?.transform;
  if (Array.isArray(t) && t.length === 6) {
    return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
  }
  const scale = number(viewport?.scale, 1);
  return [x * scale, number(viewport?.height) - y * scale];
}

function joinAdjacent(left, right, gap, height) {
  if (!left) return right;
  // PDF producers often emit one word in several touching glyph runs.
  // A measurable word-space remains a space; existing spaces are respected.
  const touching = gap <= Math.max(0.65, height * 0.12);
  const alreadySeparated = /\s$/.test(left) || /^\s/.test(right);
  const punctuation = /^[,.;:!?%)\]}]/.test(right) || /[(\[{]$/.test(left);
  return (
    left + (alreadySeparated || touching || punctuation ? "" : " ") + right
  );
}

/**
 * Return physical lines from top to bottom. Parts within a line are cells/runs
 * separated by a substantial horizontal gap. Tabs in text preserve those gaps;
 * consumers can use coordinates to distinguish tables from prose columns.
 */
export function pageText(textContent, viewport = {}) {
  const scale = number(
    viewport.scale,
    Array.isArray(viewport.transform)
      ? Math.hypot(viewport.transform[0], viewport.transform[1]) || 1
      : 1,
  );
  const positioned = [];
  for (const [order, item] of (textContent?.items || []).entries()) {
    if (typeof item.str !== "string" || !item.str.trim()) continue;
    const t = item.transform || [1, 0, 0, 1, 0, 0];
    const [x, baseline] = viewportPoint(viewport, number(t[4]), number(t[5]));
    const height = Math.max(
      1,
      Math.abs(number(item.height, Math.hypot(t[2], t[3]) || 12)) * scale,
    );
    const width = Math.max(0, Math.abs(number(item.width)) * scale);
    positioned.push({
      text: item.str.replace(/\u0000/g, ""),
      x,
      y: baseline - height,
      baseline,
      width,
      height,
      order,
    });
  }
  positioned.sort(
    (a, b) => a.baseline - b.baseline || a.x - b.x || a.order - b.order,
  );
  const rows = [];
  for (const item of positioned) {
    const previous = rows.at(-1);
    const tolerance = Math.max(
      2,
      Math.min(item.height, previous?.height || item.height) * 0.32,
    );
    if (previous && Math.abs(previous.baseline - item.baseline) <= tolerance) {
      previous.items.push(item);
      previous.height = Math.max(previous.height, item.height);
    } else
      rows.push({
        baseline: item.baseline,
        height: item.height,
        items: [item],
      });
  }

  const lines = rows.map((row) => {
    row.items.sort((a, b) => a.x - b.x || a.order - b.order);
    const cells = [];
    for (const item of row.items) {
      const prior = cells.at(-1);
      const gap = prior ? item.x - (prior.x + prior.width) : Infinity;
      // A gap larger than an ordinary word-space is kept, rather than flattened.
      if (
        prior &&
        gap <= Math.max(12, Math.max(prior.height, item.height) * 1.5)
      ) {
        prior.text = joinAdjacent(
          prior.text,
          item.text,
          gap,
          Math.max(prior.height, item.height),
        );
        prior.width = Math.max(prior.width, item.x + item.width - prior.x);
        prior.height = Math.max(prior.height, item.height);
      } else
        cells.push({
          text: item.text,
          x: item.x,
          width: item.width,
          height: item.height,
        });
    }
    const parts = cells.map((cell) => ({
      ...cell,
      text: cell.text.replace(/[ \u00a0]+/g, " ").trim(),
    }));
    const left = Math.min(...row.items.map((item) => item.x));
    const right = Math.max(...row.items.map((item) => item.x + item.width));
    return {
      text: parts.map((part) => part.text).join("\t"),
      x: left,
      y: Math.min(...row.items.map((item) => item.y)),
      width: right - left,
      height: Math.max(...row.items.map((item) => item.height)),
      parts,
    };
  });
  return {
    text: lines.map((line) => line.text).join("\n"),
    lines,
    width: number(viewport.width),
    height: number(viewport.height),
  };
}
