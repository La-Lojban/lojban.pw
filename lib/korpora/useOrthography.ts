import { useEffect, useState } from "react";
import { defaultOrthography, orthographies, type Orthography } from "./orthography";

const storageKey = "korpora.orthography";

export function useOrthography() {
  const [value, setValue] = useState<Orthography>(defaultOrthography);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved && Object.hasOwn(orthographies, saved)) setValue(saved as Orthography);
    } catch {
      // The control also works without persistent storage.
    }
  }, []);

  function onChange(next: Orthography) {
    setValue(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Keep the in-memory selection if storage is unavailable.
    }
  }

  return { value, onChange };
}

export type OrthographyPreference = ReturnType<typeof useOrthography>;
