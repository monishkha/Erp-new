import { useEffect, useState } from 'react';

export type PlatformTheme = 'dark' | 'light';

const STORAGE_KEY = 'school-office-theme';
const THEME_EVENT = 'school-office-theme-change';

function readStoredTheme(): PlatformTheme {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function applyDocumentTheme(theme: PlatformTheme) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('theme-light', theme === 'light');
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

export function usePlatformTheme(): {
  theme: PlatformTheme;
  setTheme: (next: PlatformTheme) => void;
  toggleTheme: () => void;
} {
  const [theme, setThemeState] = useState<PlatformTheme>(() => {
    const initial = readStoredTheme();
    applyDocumentTheme(initial);
    return initial;
  });

  useEffect(() => {
    applyDocumentTheme(theme);
  }, [theme]);

  useEffect(() => {
    const onThemeSync = (evt: Event) => {
      const detail = (evt as CustomEvent<PlatformTheme>).detail;
      if (detail === 'light' || detail === 'dark') {
        setThemeState(detail);
      } else {
        setThemeState(readStoredTheme());
      }
    };
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === STORAGE_KEY) {
        setThemeState(evt.newValue === 'light' ? 'light' : 'dark');
      }
    };
    window.addEventListener(THEME_EVENT, onThemeSync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onThemeSync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setTheme = (next: PlatformTheme) => {
    setThemeState(next);
    applyDocumentTheme(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<PlatformTheme>(THEME_EVENT, { detail: next }));
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  return { theme, setTheme, toggleTheme };
}
