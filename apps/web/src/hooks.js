import { useCallback, useEffect, useState } from 'react';
import { get } from './api.js';

// Load something from the API. reload() fetches it again after a change.
export function useLoad(path) {
  const [state, setState] = useState({ data: null, error: null });

  const reload = useCallback(async () => {
    try {
      setState({ data: await get(path), error: null });
    } catch (error) {
      setState((old) => ({ data: old.data, error }));
    }
  }, [path]);

  useEffect(() => { reload(); }, [reload]);
  return { ...state, reload };
}

// Is a real AI model connected, or only the simple rules?
export const useEngine = () => useLoad('/ai/engine').data;

// Like useState, but the choice is still there next time. Only for small choices, never for shop data.
export function useSaved(name, first) {
  const [value, setValue] = useState(() => localStorage.getItem(name) ?? first);
  return [value, (next) => {
    localStorage.setItem(name, next);
    setValue(next);
  }];
}
