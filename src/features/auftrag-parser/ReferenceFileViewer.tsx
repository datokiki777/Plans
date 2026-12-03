import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { getPdfjs } from "./pdfjsLoader";
import { Button } from "@/shared/ui/Button";
import "./ReferenceFileViewer.css";

/**
 * Renders one "+ სხვა" reference file for on-screen viewing only - it is
 * never parsed, just displayed, so a job's other paperwork/photos (a
 * different template's order PDF, a hand-drawn note, a photo) can be read
 * by eye while filling in a new job, alongside the parsed PDF's own data.
 *
 * A PDF is rendered page by page onto a <canvas> via pdf.js (the same
 * library already bundled for the main parser, so this adds no extra
 * download) instead of being handed to the browser's native PDF viewer -
 * Android WebView's <iframe>/<embed> PDF support is inconsistent (it can
 * trigger a download instead of showing the file inline), while canvas
 * rendering behaves the same way everywhere. Pinch-to-zoom on the rendered
 * canvas/image works like on any other page content (this app's viewport
 * never disables it), so no separate zoom control is needed.
 *
 * `pageIndex`/`onPageChange` make the PDF page a controlled value (owned by
 * the caller's store, see ReferenceFile) rather than local state - this
 * component unmounts whenever the user navigates away from the page and
 * back, so page position has to live outside it to survive that.
 */
export function ReferenceFileViewer({ file, pageIndex, onPageChange }: { file: File; pageIndex: number; onPageChange: (index: number) => void }) {
  if (file.type.startsWith("image/")) {
    return <ReferenceImageViewer file={file} />;
  }
  return <ReferencePdfViewer file={file} pageIndex={pageIndex} onPageChange={onPageChange} />;
}

function ReferenceImageViewer({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (!url) return null;
  return <img src={url} alt={file.name} className="reference-viewer__image" />;
}

function ReferencePdfViewer({ file, pageIndex, onPageChange }: { file: File; pageIndex: number; onPageChange: (index: number) => void }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Loading the document is kept separate from rendering a page (below) so
  // switching pages never re-reads/re-parses the whole file.
  useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;
    setDoc(null);
    setError(null);
    (async () => {
      try {
        const pdfjs = await getPdfjs();
        const buffer = await file.arrayBuffer();
        const pdfDoc = await pdfjs.getDocument({ data: buffer }).promise;
        if (cancelled) {
          void pdfDoc.loadingTask.destroy();
          return;
        }
        loadedDoc = pdfDoc;
        setDoc(pdfDoc);
      } catch {
        if (!cancelled) setError("ვერ გაიხსნა ეს ფაილი.");
      }
    })();
    return () => {
      cancelled = true;
      if (loadedDoc) void loadedDoc.loadingTask.destroy();
    };
  }, [file]);

  // A page index carried over from before this document loaded (e.g. the
  // file slot was replaced by a shorter one) is clamped to what actually
  // exists, rather than trying to render a page that isn't there.
  const clampedPageIndex = doc ? Math.min(Math.max(pageIndex, 0), doc.numPages - 1) : 0;

  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(clampedPageIndex + 1);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvas, viewport }).promise;
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, clampedPageIndex]);

  if (error) return <p className="reference-viewer__error">{error}</p>;
  if (!doc) return <p className="reference-viewer__loading">იხსნება…</p>;

  return (
    <div className="reference-viewer__pdf">
      <canvas ref={canvasRef} className="reference-viewer__canvas" />
      {doc.numPages > 1 && (
        <div className="reference-viewer__pager">
          <Button disabled={clampedPageIndex === 0} onClick={() => onPageChange(clampedPageIndex - 1)}>
            ← წინა
          </Button>
          <span className="reference-viewer__page-count">
            გვერდი {clampedPageIndex + 1} / {doc.numPages}
          </span>
          <Button disabled={clampedPageIndex === doc.numPages - 1} onClick={() => onPageChange(clampedPageIndex + 1)}>
            შემდეგი →
          </Button>
        </div>
      )}
    </div>
  );
}
