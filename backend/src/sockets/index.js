import { Server } from 'socket.io';
import env from '../config/env.js';
import { userFromToken } from '../middleware/auth.js';
import { ROLES } from '../config/roles.js';

let io = null;

const STATEWIDE_ROLES = [ROLES.SUPER_ADMIN, ROLES.STATE_ADMIN, ROLES.VERIFICATION_OFFICER, ROLES.VIEWER];

export function initSockets(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: env.CLIENT_ORIGINS, credentials: true },
    pingInterval: 20000,
    pingTimeout: 20000,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const user = await userFromToken(token);
      if (!user) return next(new Error('Account inactive or not found'));
      socket.data.user = user;
      next();
    } catch {
      next(new Error('Session expired or invalid'));
    }
  });

  io.on('connection', (socket) => {
    const u = socket.data.user;
    socket.join(`user:${u._id}`);
    if (STATEWIDE_ROLES.includes(u.role)) socket.join('statewide');
    if (u.role === ROLES.LGA_COORDINATOR && u.assignedLga) socket.join(`lga:${u.assignedLga}`);
    if (u.role === ROLES.WARD_COORDINATOR && u.assignedWard) socket.join(`ward:${u.assignedWard}`);
    socket.emit('connected', { at: new Date().toISOString() });
  });

  return io;
}

/**
 * Broadcasts an operational event to everyone authorised to see it:
 * state-wide roles always; LGA and ward coordinators only for their own area.
 * Field observers never receive operational broadcasts.
 */
export function broadcastOps(event, payload, { lga, ward } = {}) {
  if (!io) return;
  const rooms = ['statewide'];
  if (lga) rooms.push(`lga:${lga}`);
  if (ward) rooms.push(`ward:${ward}`);
  io.to(rooms).emit(event, payload);
}

export function emitToUser(userId, event, payload) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
}

export const getIO = () => io;
