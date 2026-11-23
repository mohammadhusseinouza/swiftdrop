import { useEffect, useRef, useState } from 'react';
import type { SetURLSearchParams } from 'react-router-dom';
import { useDebouncedValue } from './useDebouncedValue';

/** URL key for a page's free-text search. */
export const SEARCH_PARAM = 'q';

/**
 * Free-text search state for a list page, with the URL as the source of truth
 * (a refresh or a shared link keeps the same search).
 *
 * `input` is the live text-box value; it is committed to `?q=` only after the
 * user pauses (debounced), and every commit resets `page` so the new result
 * set starts at page 1. `search` is the committed, trimmed value to send to
 * the server (undefined when empty). Filtering itself is always server-side.
 */
export function useUrlSearchQuery(sp: URLSearchParams, setSp: SetURLSearchParams, delayMs = 300) {
  const search = (sp.get(SEARCH_PARAM) ?? '').trim();
  const [input, setInput] = useState(search);
  const debounced = useDebouncedValue(input, delayMs);

  // Back/forward navigation or a link changes the URL — follow it.
  useEffect(() => setInput(search), [search]);

  const spRef = useRef(sp);
  spRef.current = sp;

  useEffect(() => {
    const next = debounced.trim();
    const current = (spRef.current.get(SEARCH_PARAM) ?? '').trim();
    if (next === current) return;
    const params = new URLSearchParams(spRef.current);
    if (next === '') params.delete(SEARCH_PARAM);
    else params.set(SEARCH_PARAM, next);
    params.delete('page');
    setSp(params, { replace: true });
  }, [debounced, setSp]);

  return { input, setInput, search: search === '' ? undefined : search };
}
