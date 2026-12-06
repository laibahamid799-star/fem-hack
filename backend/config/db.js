import mongoose from 'mongoose';

const cached = globalThis.__sahulatMongoose || { conn: null, promise: null };
globalThis.__sahulatMongoose = cached;

export function isMongoConfigured() {
  return Boolean(process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0);
}

export async function connectDB() {
  if (!isMongoConfigured()) {
    return null;
  }

  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(process.env.MONGODB_URI, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
      })
      .then((mongooseInstance) => mongooseInstance)
      .catch((err) => {
        cached.promise = null;
        console.error('[Sahulat DB] MongoDB connection failed:', err.message);
        return null;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

export function isMongoConnected() {
  return mongoose.connection.readyState === 1;
}
