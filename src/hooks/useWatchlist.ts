import { useCallback, useMemo, useState } from "react";

const STORAGE_KEY = "ctn_watchlist_member_ids";

function readInitialWatchlist(): { ids: string[]; unavailable: boolean } {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return { ids: [], unavailable: true };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Probe write availability without leaving stray keys if already empty
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
      return { ids: [], unavailable: false };
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const cleaned = Array.from(
        new Set(
          parsed
            .filter((item): item is string => typeof item === "string")
            .map((id) => id.trim())
            .filter(Boolean)
        )
      );
      return { ids: cleaned, unavailable: false };
    }
    return { ids: [], unavailable: false };
  } catch {
    return { ids: [], unavailable: true };
  }
}

export interface WatchlistController {
  watchlistIds: string[];
  watchlistSet: Set<string>;
  storageUnavailable: boolean;
  isWatchlisted: (memberId: string) => boolean;
  toggleWatchlist: (memberId: string) => void;
  removeFromWatchlist: (memberId: string) => void;
}

export function useWatchlist(): WatchlistController {
  const [initial] = useState(() => readInitialWatchlist());
  const [watchlistIds, setWatchlistIds] = useState<string[]>(initial.ids);
  const [storageUnavailable, setStorageUnavailable] = useState<boolean>(
    initial.unavailable
  );

  const persistIds = useCallback((nextIds: string[]) => {
    try {
      if (typeof window === "undefined" || !window.localStorage) {
        setStorageUnavailable(true);
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextIds));
    } catch {
      setStorageUnavailable(true);
    }
  }, []);

  const watchlistSet = useMemo(() => new Set(watchlistIds), [watchlistIds]);

  const isWatchlisted = useCallback(
    (memberId: string) => watchlistSet.has(memberId),
    [watchlistSet]
  );

  const toggleWatchlist = useCallback(
    (memberId: string) => {
      setWatchlistIds((prev) => {
        const exists = prev.includes(memberId);
        const next = exists
          ? prev.filter((id) => id !== memberId)
          : [...prev, memberId];
        persistIds(next);
        return next;
      });
    },
    [persistIds]
  );

  const removeFromWatchlist = useCallback(
    (memberId: string) => {
      setWatchlistIds((prev) => {
        if (!prev.includes(memberId)) return prev;
        const next = prev.filter((id) => id !== memberId);
        persistIds(next);
        return next;
      });
    },
    [persistIds]
  );

  return {
    watchlistIds,
    watchlistSet,
    storageUnavailable,
    isWatchlisted,
    toggleWatchlist,
    removeFromWatchlist,
  };
}
