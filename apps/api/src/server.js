import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

const server = createApp().listen(config.PORT, () => {
  console.log(`AI Munim API is running on http://localhost:${config.PORT}`);
});

// The host sends SIGTERM before it stops us. Finish open requests first.
process.on('SIGTERM', () => {
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
});
