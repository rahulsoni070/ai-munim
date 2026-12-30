// In production, Express also serves the built React files.
// One address for both means one deploy, and the login cookie always works.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';

const DIST = fileURLToPath(new URL('../../web/dist/', import.meta.url));

export function serveWebsite(app) {
  if (!existsSync(DIST)) return; // while developing, Vite serves the website instead

  app.use(express.static(DIST, { index: false }));
  // React Router handles page addresses like /udhaar, so always send index.html.
  app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: DIST }));
}
