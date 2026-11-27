import mongoose from 'mongoose';
import env from './env.js';

let memoryServer = null;

export async function connectDatabase() {
  let uri = env.MONGODB_URI;
  if (uri === 'memory') {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri('apc_lagos_situation_room');
    console.log('[db] Using in-memory MongoDB (development only, data is not persisted)');
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
  return { isMemory: !!memoryServer };
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

export const isMemoryDb = () => !!memoryServer;
