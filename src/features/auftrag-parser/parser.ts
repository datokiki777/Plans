import type { PDFPageProxy } from "pdfjs-dist";
import { getPdfjs } from "./pdfjsLoader";
import type { AuftragMeta, AuftragRow, ParsedAuftrag } from "./types";

/**
 * Parses a Badelix/Handwerk-IO "Auftraginformation" PDF's "Material" table
 * into structured rows. Pure, React-independent (see parser.test.ts for the
 * real end-to-end tests against sample PDFs) - callers (the UI) only ever
 * import `parseAuftragPdf`.
 *
 * How the layout is read: pdf.js's getTextContent() already joins same-line,
 * same-column text runs into one item (e.g. a whole "XPS Platte Styrodur
 * 20mm 120x60cm" Bezeichnung cell is one item), so a table "line" is just
 * the handful of items sharing the same vertical position - no word-level
 * x-range fiddling needed. The header row ("#" / "ID" / "Bezeichnung" /
 * "Einheit" / "Anzahl") gives us each column's x position; every later item
 * is assigned to whichever column it's horizontally closest to. A new
 * table row starts when a line has a purely-numeric item in the "#" column
 * whose value is greater than the previous row's number; anything else
 * encountered while a row is already open is a wrapped continuation of
 * that same row (see joinContinuation below for the id/name-vs-unit
 * spacing rule). The table ends the moment a "Notizen" marker is seen, so
 * the Notizen section's own "#"-numbered rows (which restart at 1) are
 * never mistaken for more material rows.
 *
 * Multi-page tables: some templates (seen on a real 3-page order) print
 * their own "Badelix GmbH..." footer block at the bottom of EVERY page,
 * not just once at the true end of the document - so that text can never
 * be used as an end-of-table signal (it used to be, and that made the
 * parser stop after page 1). Instead every page's own footer is skipped
 * by its vertical position alone (it always sits in the bottom margin,
 * well below the last real row), on every page including the first.
 */

const HEADER_TEXT_TO_KEY: Record<string, ColumnKey> = {
  "#": "nr",
  ID: "id",
  Bezeichnung: "name",
  Einheit: "unit",
  Anzahl: "qty"
};

type ColumnKey = "nr" | "id" | "name" | "unit" | "qty";

interface RawItem {
  top: number;
  x: number;
  text: string;
}

interface PageLine {
  pageIndex: number;
  pageHeight: number;
  top: number;
  items: RawItem[];
}

interface DraftRow {
  nr: number;
  id: string;
  name: string;
  unit: string;
  qtyRaw: string;
}

const LINE_TOLERANCE = 2; // pt - items within this of each other share a visual line (a bold label and its value can sit ~1.5pt apart on the same visual row)
const BANNER_TOP_LIMIT = 60; // pt - the repeated page title/order-number banner on every page
const FOOTER_MARGIN_PT = 70; // pt from the bottom edge - the repeated per-page "Badelix GmbH..." footer block. Seen starting ~62pt from the bottom on an 841.89pt page, with the last real row always well clear of it (~80pt+ from the bottom), so 70 catches the footer without ever touching real content.

function joinWithSpace(a: string, b: string): string {
  const left = a.trim();
  const right = b.trim();
  if (!left) return right;
  if (!right) return left;
  return `${left} ${right}`;
}

async function extractPageLines(page: PDFPageProxy, pageIndex: number): Promise<PageLine[]> {
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items: RawItem[] = [];
  for (const raw of content.items) {
    if (!("str" in raw)) continue;
    const text = raw.str.trim();
    if (!text) continue;
    items.push({
      top: viewport.height - raw.transform[5],
      x: raw.transform[4],
      text
    });
  }
  items.sort((a, b) => a.top - b.top || a.x - b.x);

  const lines: PageLine[] = [];
  for (const item of items) {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.top - item.top) <= LINE_TOLERANCE) {
      last.items.push(item);
    } else {
      lines.push({ pageIndex, pageHeight: viewport.height, top: item.top, items: [item] });
    }
  }
  return lines;
}

function classifyColumn(columns: Array<{ key: ColumnKey; x: number }>, x: number): ColumnKey {
  // Callers only ever pass the non-empty `columns` built from the header
  // row (checked for emptiness where it's built), so there's always a
  // first element to start from.
  let best = columns[0] as { key: ColumnKey; x: number };
  let bestDistance = Math.abs(x - best.x);
  for (const col of columns) {
    const distance = Math.abs(x - col.x);
    if (distance < bestDistance) {
      best = col;
      bestDistance = distance;
    }
  }
  return best.key;
}

function lineText(line: PageLine): string[] {
  return line.items.map((it) => it.text);
}

function extractMeta(linesBeforeMaterial: PageLine[], fileName: string): AuftragMeta {
  let adresse = "";
  let kunde = "";
  let sachbearbeiter = "";
  let vertriebler = "";
  let kundeLineIndex = -1;

  for (let i = 0; i < linesBeforeMaterial.length; i++) {
    const line = linesBeforeMaterial[i] as PageLine;
    const next = linesBeforeMaterial[i + 1];
    for (const item of line.items) {
      if (item.text === "Baustellenadresse" && next) {
        adresse = lineText(next).join(" ").trim();
      } else if (item.text === "Kunde" && next) {
        kunde = lineText(next).join(" ").trim();
        kundeLineIndex = i;
      } else if (item.text === "Sachbearbeiter:") {
        sachbearbeiter = line.items
          .filter((x) => x !== item)
          .map((x) => x.text)
          .join(" ")
          .trim();
      } else if (item.text === "Vertriebler:") {
        vertriebler = line.items
          .filter((x) => x !== item)
          .map((x) => x.text)
          .join(" ")
          .trim();
      }
    }
  }

  // Everything between the "Kunde" row (name + repeated address) and the
  // "Adresse" label below it is contact info in these PDFs - a phone
  // number, sometimes two (landline/mobile), and/or an email, never under
  // one consistent label. This area prints the "Ansprechpartner" and
  // "Kunde" columns side by side, so the customer's name and address show
  // up again here verbatim (sometimes as one combined line matching
  // `kunde`/`adresse` exactly, sometimes split across several lines that
  // together make up `adresse`) - those are dropped since `kunde`/`adresse`
  // already cover them and repeating them added nothing. An email address
  // is dropped too (not needed). What's left - expected to be phone
  // numbers - is kept as-is rather than parsed further.
  const kontaktLines: string[] = [];
  if (kundeLineIndex >= 0) {
    for (let i = kundeLineIndex + 1; i < linesBeforeMaterial.length; i++) {
      const line = linesBeforeMaterial[i] as PageLine;
      if (line.items.some((it) => it.text === "Adresse")) break;
      const text = lineText(line).join(" ").trim();
      if (!text) continue;
      if (text === kunde) continue; // same customer name, printed again in the adjacent column
      if (adresse && adresse.includes(text)) continue; // part (or all) of the same address, printed again here
      if (text.includes("@")) continue; // email - not needed
      if (kontaktLines[kontaktLines.length - 1] !== text) kontaktLines.push(text);
    }
  }

  return { fileName, adresse, kunde, sachbearbeiter, vertriebler, kontakt: kontaktLines.join(" / ") };
}

function parseNumber(raw: string): number {
  const n = Number.parseFloat(raw.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export async function parseAuftragBuffer(data: Uint8Array, fileName: string): Promise<ParsedAuftrag> {
  const pdfjs = await getPdfjs();
  const doc = await pdfjs.getDocument({ data }).promise;

  const allLines: PageLine[] = [];
  for (let pageIndex = 0; pageIndex < doc.numPages; pageIndex++) {
    const page = await doc.getPage(pageIndex + 1);
    const pageLines = await extractPageLines(page, pageIndex);
    allLines.push(...pageLines);
  }

  const materialIdx = allLines.findIndex((line) => line.items.some((it) => it.text === "Material"));
  if (materialIdx === -1) {
    throw new Error("ვერ ვიპოვე „Material“ სექცია - ეს შეიძლება არ იყოს მხარდაჭერილი ტიპის PDF.");
  }
  const materialPageIndex = (allLines[materialIdx] as PageLine).pageIndex;

  const headerLine = allLines[materialIdx + 1];
  const columns: Array<{ key: ColumnKey; x: number }> = [];
  if (headerLine) {
    for (const item of headerLine.items) {
      const key = HEADER_TEXT_TO_KEY[item.text];
      if (key) columns.push({ key, x: item.x });
    }
  }
  if (columns.length === 0) {
    throw new Error("ვერ ვიპოვე ცხრილის სათაურის სტრიქონი („#“, „ID“, „Bezeichnung“...).");
  }

  const meta = extractMeta(allLines.slice(0, materialIdx), fileName);

  const rows: DraftRow[] = [];
  let current: DraftRow | null = null;

  outer: for (let i = materialIdx + 2; i < allLines.length; i++) {
    const line = allLines[i] as PageLine;
    if (line.pageIndex !== materialPageIndex && line.top < BANNER_TOP_LIMIT) {
      continue; // the repeated top banner on a continuation page
    }
    if (line.pageHeight - line.top < FOOTER_MARGIN_PT) {
      continue; // the repeated per-page footer ("Badelix GmbH...") - boilerplate, not an end-of-table marker
    }
    if (line.items.some((it) => it.text === "Notizen")) {
      break outer; // end of the Material table, for good
    }

    const byColumn: Partial<Record<ColumnKey, string[]>> = {};
    for (const item of line.items) {
      const key = classifyColumn(columns, item.x);
      (byColumn[key] ??= []).push(item.text);
    }

    const nrText = byColumn.nr?.[0];
    const nrValue = nrText && /^\d+$/.test(nrText) ? Number(nrText) : null;
    const isNewRow = nrValue !== null && (current === null || nrValue > current.nr);

    if (isNewRow && nrValue !== null) {
      current = {
        nr: nrValue,
        id: (byColumn.id?.[0] ?? "").trim(),
        name: (byColumn.name?.[0] ?? "").trim(),
        unit: (byColumn.unit?.[0] ?? "").trim(),
        qtyRaw: (byColumn.qty?.[0] ?? "").trim()
      };
      rows.push(current);
    } else if (current) {
      if (byColumn.id) current.id = joinWithSpace(current.id, byColumn.id.join(" "));
      if (byColumn.name) current.name = joinWithSpace(current.name, byColumn.name.join(" "));
      if (byColumn.unit) current.unit = current.unit + byColumn.unit.join(""); // German unit words never contain spaces - a wrap is always mid-word
      if (byColumn.qty) current.qtyRaw = current.qtyRaw + byColumn.qty.join("");
    }
    // else: boilerplate line before the first row - ignored
  }

  const finalRows: AuftragRow[] = rows.map((r) => ({
    nr: r.nr,
    id: r.id,
    name: r.name,
    unit: r.unit,
    qty: parseNumber(r.qtyRaw)
  }));

  return { meta, rows: finalRows };
}

export async function parseAuftragPdf(file: File): Promise<ParsedAuftrag> {
  const buffer = await file.arrayBuffer();
  return parseAuftragBuffer(new Uint8Array(buffer), file.name);
}
