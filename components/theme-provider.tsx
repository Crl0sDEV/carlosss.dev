"use client";

import * as React from "react";

/**
 * Minimal theme provider replacing `next-themes`.
 *
 * `next-themes@0.4.6` renders its no-flash bootstrap as a React-owned
 * <script> element, which React 19 flags in dev ("Encountered a script tag
 * while rendering React component") on every client re-render. Instead, the
 * bootstrap runs through Next's <Script strategy="beforeInteractive"> in
 * app/layout.tsx (injected into <head> by Next, not rendered by React), and
 * this provider only manages state + the <html> class afterwards.
 *
 * Storage key ("theme"), class attribute ("dark"/"light" on <html>) and the
 * `useTheme()` surface ({ theme, resolvedTheme, setTheme }) intentionally
 * match the previous next-themes setup, so persisted preferences carry over.
 */

export type Theme = "light" | "dark" | "system";

interface UseThemeProps {
  theme: Theme | undefined;
  resolvedTheme: "light" | "dark" | undefined;
  setTheme: React.Dispatch<React.SetStateAction<Theme>>;
}

const ThemeContext = React.createContext<UseThemeProps>({
  theme: undefined,
  resolvedTheme: undefined,
  setTheme: () => {},
});

export const useTheme = () => React.useContext(ThemeContext);

const STORAGE_KEY = "theme";
const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

function resolveTheme(theme: Theme): "light" | "dark" {
  if (theme !== "system") return theme;
  return window.matchMedia(SYSTEM_DARK_QUERY).matches ? "dark" : "light";
}

function readStoredTheme(defaultTheme: Theme): Theme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // localStorage may be unavailable (private mode, etc.)
  }
  return defaultTheme;
}

/** Applies the theme to <html>, optionally suppressing transitions for one frame. */
function applyTheme(theme: Theme, disableTransitionOnChange: boolean) {
  const resolved = resolveTheme(theme);
  const root = document.documentElement;

  let cleanup: (() => void) | undefined;
  if (disableTransitionOnChange) {
    const style = document.createElement("style");
    style.appendChild(
      document.createTextNode(
        "*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}"
      )
    );
    document.head.appendChild(style);
    // Force the style to take effect before the class change below
    void getComputedStyle(document.body).opacity;
    cleanup = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTimeout(() => style.remove(), 1);
        });
      });
    };
  }

  root.classList.remove("light", "dark");
  root.classList.add(resolved);
  root.style.colorScheme = resolved;

  cleanup?.();
  return resolved;
}

interface ThemeProviderProps extends React.PropsWithChildren {
  defaultTheme?: Theme;
  disableTransitionOnChange?: boolean;
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  disableTransitionOnChange = false,
}: ThemeProviderProps) {
  // Lazy init reads localStorage on the client so state matches the class the
  // blocking script already applied. Consumers that render theme-dependent
  // markup guard on mount, so the server/client initial-value gap is safe.
  const [theme, setThemeState] = React.useState<Theme>(() =>
    typeof window === "undefined" ? defaultTheme : readStoredTheme(defaultTheme)
  );
  const [resolvedTheme, setResolvedTheme] = React.useState<"light" | "dark" | undefined>(() =>
    typeof window === "undefined" ? undefined : resolveTheme(readStoredTheme(defaultTheme))
  );

  const themeRef = React.useRef(theme);

  const setTheme = React.useCallback<React.Dispatch<React.SetStateAction<Theme>>>(
    (value) => {
      const nextTheme = typeof value === "function" ? value(themeRef.current) : value;
      themeRef.current = nextTheme;
      try {
        window.localStorage.setItem(STORAGE_KEY, nextTheme);
      } catch {
        // Ignore storage failures; the theme still applies for this session
      }
      setThemeState(nextTheme);
      setResolvedTheme(applyTheme(nextTheme, disableTransitionOnChange));
    },
    [disableTransitionOnChange]
  );

  // Follow OS color-scheme changes while on "system"
  React.useEffect(() => {
    if (theme !== "system") return;
    const query = window.matchMedia(SYSTEM_DARK_QUERY);
    const onChange = () => {
      setResolvedTheme(applyTheme("system", disableTransitionOnChange));
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [theme, disableTransitionOnChange]);

  // Sync across tabs
  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const nextTheme = readStoredTheme(defaultTheme);
      themeRef.current = nextTheme;
      setThemeState(nextTheme);
      setResolvedTheme(applyTheme(nextTheme, disableTransitionOnChange));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [defaultTheme, disableTransitionOnChange]);

  const value = React.useMemo<UseThemeProps>(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
