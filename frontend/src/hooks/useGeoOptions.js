import { useEffect, useState } from 'react';
import { api } from '../services/api';

const cache = {};

/** LGA options for selects. Cached per session. */
export function useLgaOptions(enabled = true) {
  const [lgas, setLgas] = useState(cache.lgas || []);
  useEffect(() => {
    if (!enabled || cache.lgas) return;
    api
      .get('/lgas')
      .then((d) => {
        cache.lgas = d.items.map((l) => ({ value: l._id, label: l.name, code: l.code }));
        setLgas(cache.lgas);
      })
      .catch(() => setLgas([]));
  }, [enabled]);
  return lgas;
}

/** Ward options for a given LGA. */
export function useWardOptions(lgaId) {
  const [wards, setWards] = useState([]);
  useEffect(() => {
    if (!lgaId) {
      setWards([]);
      return;
    }
    let alive = true;
    api
      .get('/wards', { lga: lgaId, limit: 200 })
      .then((d) => alive && setWards(d.items.map((w) => ({ value: w._id, label: `${w.name} (${w.code})` }))))
      .catch(() => alive && setWards([]));
    return () => {
      alive = false;
    };
  }, [lgaId]);
  return wards;
}

/** Polling-unit options for a given ward. */
export function usePuOptions(wardId) {
  const [pus, setPus] = useState([]);
  useEffect(() => {
    if (!wardId) {
      setPus([]);
      return;
    }
    let alive = true;
    api
      .get('/polling-units', { ward: wardId, limit: 200 })
      .then((d) => alive && setPus(d.items.map((p) => ({ value: p._id, label: `${p.code} — ${p.name}` }))))
      .catch(() => alive && setPus([]));
    return () => {
      alive = false;
    };
  }, [wardId]);
  return pus;
}

export function invalidateGeoCache() {
  delete cache.lgas;
}
