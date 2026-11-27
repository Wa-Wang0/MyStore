import { useEffect } from "react";

/**
 * A dismissible notification pinned to the top of the screen.
 *
 * Used for checkout problems (e.g. a price changed while the customer was
 * filling the form). It stays visible long enough to read, can be closed by
 * hand, and is announced to screen readers as an alert.
 */
export default function Toast({ open, tone = "warning", title, children, onClose, autoHideMs = 12000 }) {
  useEffect(() => {
    if (!open || !onClose) return undefined;
    const timer = setTimeout(onClose, autoHideMs);
    return () => clearTimeout(timer);
  }, [open, onClose, autoHideMs]);

  if (!open) return null;

  return (
    <div className={`toast toast-${tone}`} role="alert" aria-live="assertive">
      <div className="toast-body">
        {title && <strong className="toast-title">{title}</strong>}
        {children}
      </div>
      {onClose && (
        <button type="button" className="toast-close" onClick={onClose} aria-label="Dismiss notification">
          &times;
        </button>
      )}
    </div>
  );
}
