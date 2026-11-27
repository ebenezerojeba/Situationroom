import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useApp } from '../context/AppContext';

/**
 * Fetches `path` with `params`, refetching when they change.
 * `refreshOn` lists socket events that trigger a debounced background refresh.
 */
export function useApi(path, params = {}, { refreshOn = [], enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(enabled);
  const [refreshedAt, setRefreshedAt] = useState(null);
  const key = JSON.stringify([path, params]);
  const reqId = useRef(0);
  const { subscribe } = useApp();

  const load = useCallback(
    async (background = false) => {
      if (!enabled || !path) return;
      const id = ++reqId.current;
      if (!background) setLoading(true);
      try {
        const d = await api.get(path, params);
        if (id === reqId.current) {
          setData(d);
          setError(null);
          setRefreshedAt(new Date());
        }
      } catch (e) {
        if (id === reqId.current) setError(e);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, enabled]
  );

  useEffect(() => {
    load();
  }, [load]);

  const refreshKey = refreshOn.join('|');
  useEffect(() => {
    if (!refreshKey) return;
    let timer;
    const trigger = () => {
      clearTimeout(timer);
      timer = setTimeout(() => load(true), 600);
    };
    const offs = refreshKey.split('|').map((ev) => subscribe(ev, trigger));
    return () => {
      clearTimeout(timer);
      offs.forEach((off) => off());
    };
  }, [refreshKey, subscribe, load]);

  return { data, error, loading, reload: load, setData, refreshedAt };
}

/** Wraps an async action with pending/error state and toast feedback. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const { toast } = useApp();
  const run = useCallback(
    async (fn, { success, onError } = {}) => {
      setPending(true);
      try {
        const r = await fn();
        if (success) toast({ title: success, tone: 'success' });
        return r;
      } catch (e) {
        toast({ title: 'Action failed', message: e.message, tone: 'error', duration: 7000 });
        onError?.(e);
        throw e;
      } finally {
        setPending(false);
      }
    },
    [toast]
  );
  return { run, pending };
}
