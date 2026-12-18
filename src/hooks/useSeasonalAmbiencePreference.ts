import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'sanrachna_ambience_enabled';
const CHANGE_EVENT = 'sanrachna:ambience-change';

function readPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch (error) {
    console.error('Unable to read the seasonal ambience preference.', error);
    return true;
  }
}

function persistPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(enabled));
  } catch (error) {
    console.error('Unable to save the seasonal ambience preference.', error);
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { enabled } }));
}

export default function useSeasonalAmbiencePreference() {
  const [enabled, setEnabled] = useState(readPreference);

  useEffect(() => {
    const handlePreferenceChange = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled?: unknown }>).detail;
      if (typeof detail?.enabled === 'boolean') setEnabled(detail.enabled);
    };
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setEnabled(event.newValue !== 'false');
    };

    window.addEventListener(CHANGE_EVENT, handlePreferenceChange);
    window.addEventListener('storage', handleStorageChange);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handlePreferenceChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const toggle = useCallback(() => {
    const nextEnabled = !enabled;
    setEnabled(nextEnabled);
    persistPreference(nextEnabled);
  }, [enabled]);

  return { enabled, toggle };
}
