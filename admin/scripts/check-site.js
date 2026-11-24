'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const express = require('express');
const { buildSite, PAGE_FILES } = require('../src/publish/render');

const sourceRoot = path.resolve(__dirname, '../..');
const watched = ['index.html', 'sitemap.xml', 'v2/index.html'];
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const run = (command, args, cwd) => new Promise((resolve, reject) => {
  const child = spawn(command, args, { cwd, stdio: 'inherit' });
  child.once('error', reject);
  child.once('close', code => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`)));
});

async function main() {
  const before = await Promise.all(watched.map(async name => hash(await fs.readFile(path.join(sourceRoot, name)))));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'zipstring-site-acceptance-'));
  let server;
  try {
    const site = path.join(root, 'site'), started = Date.now();
    const files = await buildSite({ sourceRoot, outputRoot: site, content: { pageText: {}, images: {}, tricks: {} } });
    for (const name of [...PAGE_FILES, 'sitemap.xml']) if (!files.has(name)) throw new Error(`Incomplete site: ${name}`);
    server = express().use(express.static(site)).listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    await run('python3', [path.join(sourceRoot, 'v2/check.py'), `http://127.0.0.1:${server.address().port}`], sourceRoot);
    await run('python3', ['-m', 'unittest', 'discover', '-s', 'v2', '-p', 'test_site.py'], site);
    const after = await Promise.all(watched.map(async name => hash(await fs.readFile(path.join(sourceRoot, name)))));
    if (before.some((value, index) => value !== after[index])) throw new Error('Site source changed during acceptance');
    const bytes = [...files.values()].reduce((sum, data) => sum + data.length, 0);
    console.log(`Acceptance passed: ${PAGE_FILES.length} pages, ${files.size} files, ${(bytes / 1048576).toFixed(1)} MiB, ${((Date.now() - started) / 1000).toFixed(1)} s`);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await fs.rm(root, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
