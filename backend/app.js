import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB, isMongoConnected } from './config/db.js';
import { isCloudinaryConfigured } from './config/cloudinary.js';
import { isMailerConfigured } from './config/mailer.js';
import { getAllowedOrigins } from './socket.js';
import { rejectNoSqlInjection } from './middleware/auth.js';
import authRoutes from './routes/authRoutes.js';
import serviceRoutes from './routes/serviceRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import walletRoutes from './routes/walletRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import { ensureDefaultServices } from './data/store.js';

const app = express();

// Trust Vercel / reverse-proxy headers
app.set('trust proxy', 1);

const allowedOrigins = getAllowedOrigins();

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server / Postman requests without Origin header
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origin not allowed by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-idempotency-key', 'X-Idempotency-Key'],
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(rejectNoSqlInjection);

// Ensure database connection (serverless-cached) and default catalog services on API calls
app.use('/api', async (_req, _res, next) => {
  try {
    await connectDB();
    await ensureDefaultServices();
    return next();
  } catch (err) {
    return next(err);
  }
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Sahulat API',
    database: isMongoConnected() ? 'mongodb' : 'preview-memory',
    storage: isCloudinaryConfigured() ? 'cloudinary' : 'memory-buffer',
    mailer: isMailerConfigured() ? 'smtp' : 'preview-log',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/providers', providerRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/reviews', reviewRoutes);

// 404 handler for unknown API routes
app.use('/api', (_req, res) => {
  res.status(404).json({ message: 'API endpoint not found.' });
});

// Centralized error handler
app.use((err, _req, res, _next) => {
  if (err && err.message && err.message.includes('CORS')) {
    return res.status(403).json({ message: err.message });
  }
  console.error('[Sahulat API Error]', err?.message || err);
  const status = err?.status || 500;
  return res.status(status).json({
    message: status >= 500 ? 'Something went wrong on the server.' : err.message,
  });
});

export default app;
