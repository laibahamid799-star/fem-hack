import 'dotenv/config';
import http from 'http';
import app from './app.js';
import { initSocket } from './socket.js';
import { connectDB } from './config/db.js';
import { ensureMemorySeeded } from './data/store.js';

const PORT = Number(process.env.PORT) || 5000;

// Conditional listen for local development — Vercel Serverless invokes the exported app directly
if (!process.env.VERCEL) {
  const httpServer = http.createServer(app);
  initSocket(httpServer);

  (async () => {
    await connectDB();
    await ensureMemorySeeded();
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Sahulat API + Socket.IO server listening on http://localhost:${PORT}`);
    });
  })();
}

export default app;
