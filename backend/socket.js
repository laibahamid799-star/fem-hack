import { Server } from 'socket.io';
import { verifyJwtString } from './middleware/auth.js';
import store from './data/store.js';

let ioInstance = null;

export function getAllowedOrigins() {
  const origins = [
    'http://localhost:5173',
    'http://localhost:3000',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3000',
  ];
  if (process.env.CLIENT_URL) {
    process.env.CLIENT_URL.split(',').forEach((o) => {
      const clean = o.trim().replace(/\/$/, '');
      if (clean) origins.push(clean);
    });
  }
  if (process.env.APP_URL) {
    const clean = process.env.APP_URL.trim().replace(/\/$/, '');
    if (clean) origins.push(clean);
  }
  return Array.from(new Set(origins));
}

export function initSocket(httpServer) {
  const allowedOrigins = getAllowedOrigins();

  ioInstance = new Server(httpServer, {
    path: '/socket.io',
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by Socket.IO CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  });

  // Mandatory JWT authentication for every Socket.IO connection
  ioInstance.use(async (socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization || '';
      const rawToken =
        socket.handshake.auth?.token ||
        (authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '');

      if (!rawToken) {
        return next(new Error('Authentication token required for live updates.'));
      }

      const decoded = verifyJwtString(rawToken);
      const user = await store.findUserById(decoded.sub);
      if (!user || !user.isActive) {
        return next(new Error('Invalid or inactive account.'));
      }

      socket.user = {
        id: String(user._id),
        role: user.role,
        name: user.name,
      };
      return next();
    } catch {
      return next(new Error('Invalid or expired socket token.'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const { id, role } = socket.user;
    socket.join(`user:${id}`);
    socket.join(`role:${role}`);

    socket.emit('socket:ready', {
      userId: id,
      role,
      connectedAt: new Date().toISOString(),
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
}

export function emitToRole(role, event, payload) {
  if (!ioInstance || !role) return;
  ioInstance.to(`role:${role}`).emit(event, payload);
}
