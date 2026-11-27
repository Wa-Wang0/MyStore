import { useEffect, useState } from "react";

const KEY = "kubo-theme";

function initialTheme() {
  if (typeof window === "undefined") return "light";
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === "dark" || stored === "light") return stored;
  } catch {
    /* storage blocked: fall back to the system preference */
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Sun/moon button in the header. The choice survives reloads. */
export default function ThemeToggle() {
  const [theme, setTheme] = useState(initialTheme);
  const dark = theme === "dark";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* the theme still applies for this page */
    }
  }, [theme]);

  const label = dark ? "Switch to light theme" : "Switch to dark theme";

  return (
    <button type="button" className="theme-toggle-btn" onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label} title={label} aria-pressed={dark}>
      {dark ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.5 6.5 0 0 0 10 10Z" />
        </svg>
      )}
    </button>
  );
}
