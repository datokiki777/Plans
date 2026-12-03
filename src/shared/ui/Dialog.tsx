import { useEffect, type ReactNode } from "react";
import "./Dialog.css";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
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
export function Dialog({ open, onClose, title, children, footer }: DialogProps) {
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

  if (!open) return null;

  return (
    <div className="ui-dialog-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ui-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ui-dialog__body">
          <h2 className="ui-dialog__title">{title}</h2>
          <div className="ui-dialog__content">{children}</div>
        </div>
        {footer && <div className="ui-dialog__footer">{footer}</div>}
      </div>
    </div>
  );
}
