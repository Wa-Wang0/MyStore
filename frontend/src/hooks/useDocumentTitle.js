import { useEffect } from "react";

/** Keep the browser tab title in sync with the current page. */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Kubo Corner` : "Kubo Corner | Coffee & Pantry";
  }, [title]);
}
