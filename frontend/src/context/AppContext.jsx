import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api, SOCKET_URL } from '../services/api';
import { useAuth } from './AuthContext';

const AppContext = createContext(null);
const EVENT_KEY = 'apc_sr_event';

/**
 * Application-wide state: metadata, selected election event, real-time socket,
 * connection status, notifications and the live activity feed.
 */
export function AppProvider({ children }) {
  const { token, user, logout } = useAuth();
  const [meta, setMeta] = useState(null);
  const [eventId, setEventIdState] = useState(() => {
    try {
      return localStorage.getItem(EVENT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [connection, setConnection] = useState({ status: 'connecting', message: '' });
  const [notifications, setNotifications] = useState({ items: [], unread: 0 });
  const [feed, setFeed] = useState([]);
  const [toasts, setToasts] = useState([]);
  const socketRef = useRef(null);
  const listeners = useRef(new Map());

  const toast = useCallback((t) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((x) => [...x.slice(-3), { id, tone: 'info', ...t }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), t.duration || 5000);
  }, []);
  const dismissToast = (id) => setToasts((x) => x.filter((y) => y.id !== id));

  const loadMeta = useCallback(async () => {
    const m = await api.get('/meta');
    setMeta(m);
    setEventIdState((cur) => (cur && m.events.some((e) => e._id === cur) ? cur : m.activeEventId || ''));
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const n = await api.get('/notifications', { limit: 20 });
      setNotifications({ items: n.items, unread: n.unread });
    } catch {
      /* non-critical */
    }
  }, []);

  useEffect(() => {
    if (!token || !user) return;
    loadMeta().catch(() => {});
    loadNotifications();
  }, [token, user, loadMeta, loadNotifications]);

  const setEventId = (id) => {
    setEventIdState(id);
    try {
      localStorage.setItem(EVENT_KEY, id);
    } catch {
      /* ignore */
    }
  };

  /** Subscribe to a socket event; returns an unsubscribe function. */
  const subscribe = useCallback((event, handler) => {
    if (!listeners.current.has(event)) listeners.current.set(event, new Set());
    listeners.current.get(event).add(handler);
    return () => listeners.current.get(event)?.delete(handler);
  }, []);

  useEffect(() => {
    if (!token || !user) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 8000,
    });
    socketRef.current = socket;
    setConnection({ status: 'connecting', message: 'Connecting to live feed…' });

    socket.on('connect', () => setConnection({ status: 'online', message: 'Live' }));
    socket.on('disconnect', (reason) =>
      setConnection({ status: 'offline', message: reason === 'io server disconnect' ? 'Disconnected by server' : 'Connection lost — reconnecting…' })
    );
    socket.on('connect_error', (err) =>
      setConnection({ status: 'offline', message: /session|auth/i.test(err.message) ? 'Session invalid — please sign in again' : 'Live feed unavailable — retrying…' })
    );
    socket.io.on('reconnect_attempt', (n) => setConnection({ status: 'connecting', message: `Reconnecting (attempt ${n})…` }));
    socket.io.on('reconnect', () => setConnection({ status: 'online', message: 'Live' }));

    socket.onAny((event, payload) => {
      listeners.current.get(event)?.forEach((fn) => fn(payload));
      listeners.current.get('*')?.forEach((fn) => fn(event, payload));
    });
    socket.on('activity', (a) => setFeed((f) => [{ ...a, id: Math.random() }, ...f].slice(0, 30)));
    socket.on('notification:new', (n) => {
      setNotifications((s) => ({ items: [n, ...s.items].slice(0, 30), unread: s.unread + 1 }));
      toast({ title: n.title, message: n.message, link: n.link, tone: 'notify' });
    });
    socket.on('settings:changed', () => loadMeta().catch(() => {}));
    socket.on('system:reset', () => logout('Demonstration data was reset. Please sign in again.'));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, user, toast, loadMeta, logout]);

  const markAllRead = async () => {
    await api.post('/notifications/read-all');
    setNotifications((s) => ({ items: s.items.map((n) => ({ ...n, read: true })), unread: 0 }));
  };
  const markRead = async (id) => {
    await api.patch(`/notifications/${id}/read`);
    setNotifications((s) => ({
      items: s.items.map((n) => (n._id === id ? { ...n, read: true } : n)),
      unread: Math.max(0, s.unread - (s.items.find((n) => n._id === id && !n.read) ? 1 : 0)),
    }));
  };

  const event = meta?.events.find((e) => e._id === eventId) || null;

  const value = useMemo(
    () => ({ meta, loadMeta, event, eventId, setEventId, connection, notifications, markAllRead, markRead, loadNotifications, feed, subscribe, toast, toasts, dismissToast }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [meta, event, eventId, connection, notifications, feed, toasts, subscribe, toast, loadMeta, loadNotifications]
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);
