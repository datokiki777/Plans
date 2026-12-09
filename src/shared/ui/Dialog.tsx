import { useEffect, useRef, type ReactNode } from "react";
import { useBackToClose } from "@/shared/lib/backNav";
import "./Dialog.css";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Scroll position to restore when the dialog opens, and a callback to
   * report further scrolling - for a caller that persists its own state
   * across a full remount (e.g. the loading list dialog, the job form),
   * so it resumes at the same scroll position instead of jumping back to
   * the top every time. Plain dialogs that don't persist state across
   * remounts can ignore both - they open at the top either way. */
  scrollTop?: number;
  onScroll?: (scrollTop: number) => void;
}

/**
 * A plain overlay (not a native <dialog>/showModal()) on purpose: a native
 * modal dialog puts itself in the browser's "top layer", which always
 * paints above everything else regardless of z-index - including the
 * app's bottom nav - and swallows every click outside the dialog box. That
 * made it impossible to tap "ამოკითხვა" (or any other nav item) to switch
 * screens while a dialog like "ახალი დატვირთვის სია" was open, even though
 * the nav was visible peeking out below the dialog. This overlay is a
 * normal, lower z-index element (see Dialog.css) so the bottom nav - which
 * has a higher z-index - stays on top and clickable even while a dialog is
 * open; tapping it leaves the dialog mounted/open underneath (its own
 * draft state is unaffected) and simply navigates the page behind it.
 */
export function Dialog({ open, onClose, title, children, footer, scrollTop, onScroll }: DialogProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  // Android Back closes the dialog instead of leaving the screen.
  useBackToClose(open, onClose);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    // Lock background scroll while a dialog is open, same as a native
    // modal would, without blocking the bottom nav's clicks.
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !scrollTop) return;
    // Wait a frame so the content (which may still be populating from a
    // restored draft) has its final layout before jumping the scroll
    // position, otherwise this can land short if the content grows after
    // the first paint.
    const id = requestAnimationFrame(() => {
      if (bodyRef.current) bodyRef.current.scrollTop = scrollTop;
    });
    return () => cancelAnimationFrame(id);
    // Intentionally only on open, not on every scrollTop change - this is
    // a one-time restore, not a controlled binding.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div className="ui-dialog-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ui-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ui-dialog__body" ref={bodyRef} onScroll={onScroll ? (e) => onScroll(e.currentTarget.scrollTop) : undefined}>
          <h2 className="ui-dialog__title">{title}</h2>
          <div className="ui-dialog__content">{children}</div>
        </div>
        {footer && <div className="ui-dialog__footer">{footer}</div>}
      </div>
    </div>
  );
}
