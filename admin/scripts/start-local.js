'use strict';
const os = require('node:os');
const path = require('node:path');
const root = path.join(os.homedir(), '.zipstring-admin-local');
const port = Number(process.env.ZIPSTRING_ADMIN_PORT || 3103);
const env = { ...process.env, NODE_ENV: 'development', LOCAL_DEV_AUTH: 'true', PORT: String(port),
  APP_BASE_URL: `http://127.0.0.1:${port}`, DATA_DIR: path.join(root, 'data'),
  PUBLISH_ROOT: path.join(root, 'published'), BACKUP_DIR: path.join(root, 'backup') };
require('../src/server').start(env).catch(error => { console.error(error.message); process.exitCode = 1; });
