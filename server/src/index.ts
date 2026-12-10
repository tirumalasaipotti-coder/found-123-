import { createApp } from './app.js';
import { env } from './config/env.js';
import { initializeFirebaseAdmin } from './config/firebase.js';

initializeFirebaseAdmin();

const app = createApp();

app.listen(env.port, '0.0.0.0', () => {
  console.log(`FindBack AI server listening on port ${env.port} (${env.nodeEnv})`);
});
