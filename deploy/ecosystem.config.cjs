// pm2 start deploy/ecosystem.config.cjs
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const common = { autorestart: true, max_restarts: 20, restart_delay: 2000, time: true };
module.exports = {
  apps: [
    { ...common, name: 'dj-api', cwd: `${root}/backend`, script: 'src/server.js', node_args: '--env-file=.env', wait_ready: true, listen_timeout: 15000, kill_timeout: 12000, max_memory_restart: '600M' },
    { ...common, name: 'dj-web', cwd: `${root}/frontend`, script: 'node_modules/next/dist/bin/next', args: 'start -p 3000 -H 127.0.0.1', env: { NODE_ENV: 'production', PORT: 3000 }, max_memory_restart: '900M' },
  ],
};
