/**
 * All of pdfjs-dist is dynamically imported (never a static top-level
 * import) so it stays out of the app's main bundle entirely and is only
 * ever downloaded once someone actually opens the parser page - see
 * ARCHITECTURE notes in parser.ts. The worker script is wired up the same
 * lazy way, via Vite's `?url` import, which gives us the worker's final
 * built/hashed URL without bundling it into this chunk.
 *
 * Kept in its own tiny module (instead of inline in parser.ts) purely so
 * tests can substitute a Node-friendly worker URL - see parser.test.ts.
 */
export async function getPdfjs() {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const workerUrl = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjsLib;
}
