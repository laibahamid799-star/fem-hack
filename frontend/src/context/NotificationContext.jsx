import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { io } from 'socket.io-client';
import api from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const NotificationContext = createContext(null);
const POLL_INTERVAL_MS = 6500; // Automatic polling fallback for Vercel serverless deployments

export function NotificationProvider({ children }) {
  const { token, isAuthenticated, setUser } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [socketConnected, setSocketConnected] = useState(false);
  const [toast, setToast] = useState(null);

  const listenersRef = useRef(new Set());
  const toastTimerRef = useRef(null);
  const socketRef = useRef(null);

  const showToast = useCallback((title, message) => {
    setToast({ id: Date.now(), title, message });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const notifySubscribers = useCallback((eventType, payload) => {
    listenersRef.current.forEach((fn) => {
      try {
        fn(eventType, payload);
      } catch {
        // Ignore subscriber error
      }
    });
  }, []);

  const subscribeRealtime = useCallback((fn) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  const fetchNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const res = await api.get('/api/notifications');
      setNotifications(res.data.notifications || []);
      setUnreadCount(res.data.unreadCount || 0);
    } catch {
      // Silent retry on next poll cycle
    }
  }, [token]);

  const markRead = useCallback(async (id) => {
    try {
      const res = await api.patch(`/api/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
      );
      if (typeof res.data.unreadCount === 'number') {
        setUnreadCount(res.data.unreadCount);
      } else {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
    } catch {
      // Ignore
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await api.patch('/api/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  }, []);

  // Hybrid Socket.IO (JWT-authenticated) + automatic polling fallback
  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      setNotifications([]);
      setUnreadCount(0);
      return undefined;
    }

    fetchNotifications();

    const socketUrl =
      (import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '').replace(
        /\/$/,
        ''
      ) || undefined;

    const socket = io(socketUrl, {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    socketRef.current = socket;

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));
    socket.on('connect_error', () => setSocketConnected(false));

    socket.on('notification:new', ({ notification }) => {
      if (!notification) return;
      setNotifications((prev) => {
        if (prev.some((item) => item._id === notification._id)) return prev;
        return [notification, ...prev].slice(0, 50);
      });
      setUnreadCount((c) => c + 1);
      showToast(notification.title, notification.message);
    });

    socket.on('booking:created', (payload) => {
      notifySubscribers('booking:created', payload);
    });

    socket.on('booking:updated', (payload) => {
      notifySubscribers('booking:updated', payload);
    });

    socket.on('provider:submitted', (payload) => {
      notifySubscribers('provider:submitted', payload);
    });

    socket.on('provider:reviewed', (payload) => {
      if (payload?.user) {
        setUser(payload.user);
      }
      notifySubscribers('provider:reviewed', payload);
    });

    // Mandatory polling fallback for Vercel serverless environments
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchNotifications();
        notifySubscribers('poll:tick', {});
      }
    }, POLL_INTERVAL_MS);

    return () => {
      clearInterval(interval);
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [isAuthenticated, token, fetchNotifications, notifySubscribers, showToast, setUser]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      socketConnected,
      toast,
      showToast,
      dismissToast,
      fetchNotifications,
      markRead,
      markAllRead,
      subscribeRealtime,
    }),
    [
      notifications,
      unreadCount,
      socketConnected,
      toast,
      showToast,
      dismissToast,
      fetchNotifications,
      markRead,
      markAllRead,
      subscribeRealtime,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
