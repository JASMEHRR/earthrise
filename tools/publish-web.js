#!/usr/bin/env node
/* Publishes the web app to the public GitHub Pages repo, so any browser can open Earthrise from a link:
   https://jasmehrr.github.io/earthrise-web/
   Only web/ is published, plus the Spotify Client ID pre-filled (a public identifier, sent in every login link).
   The YouTube key and anything else from .env are never published.
   Usage: node tools/publish-web.js */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO = 'https://github.com/JASMEHRR/earthrise-web.git';
const root = path.resolve(__dirname, '..');
const env = fs.existsSync(path.join(root, '.env')) ? fs.readFileSync(path.join(root, '.env'), 'utf8') : '';
const m = /^\s*SPOTIFY_CLIENT_ID\s*=\s*([0-9a-fA-F]{32})\s*$/m.exec(env);
const clientId = m ? m[1] : '';

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'earthrise-web-'));
const webDir = path.join(root, 'web');
fs.readdirSync(webDir).filter(f => /\.(html|js|css|png|svg|ico|webp|jpg)$/i.test(f)).forEach(f => {
  let buf = fs.readFileSync(path.join(webDir, f));
  if (f === 'index.html' && clientId) {
    const prefill = "<script>try{if(!localStorage.getItem('er.clientId'))localStorage.setItem('er.clientId'," + JSON.stringify(JSON.stringify(clientId)) + ')}catch(e){}</script>\n';
    const html = buf.toString('utf8');
    if (html.indexOf('<script src="app.js"></script>') < 0) throw new Error('index.html no longer loads app.js the expected way');
    buf = Buffer.from(html.replace('<script src="app.js"></script>', prefill + '<script src="app.js"></script>'), 'utf8');
  }
  fs.writeFileSync(path.join(out, f), buf);
});
fs.writeFileSync(path.join(out, '.nojekyll'), '');
fs.writeFileSync(path.join(out, 'README.md'), '# Earthrise\n\nSpotify now-playing visualizer. Open https://jasmehrr.github.io/earthrise-web/\n\nThis repo is generated from the private project by tools/publish-web.js; edit there, not here.\n');

// Guard: nothing secret may leave. The Client ID is allowed; API keys and tokens are not.
fs.readdirSync(out).forEach(f => {
  const t = fs.readFileSync(path.join(out, f), 'utf8');
  if (/AIza[0-9A-Za-z_-]{35}/.test(t) || /refresh_token"\s*:\s*"[A-Za-z0-9_-]{20,}/.test(t)) throw new Error('Refusing to publish: ' + f + ' contains a key or token');
});

const git = (...args) => execFileSync('git', args, { cwd: out, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
git('init', '-q', '-b', 'main');
git('add', '-A');
git('-c', 'user.name=Earthrise publish', '-c', 'user.email=earthrise@users.noreply.github.com', 'commit', '-q', '-m', 'Publish web app');
git('push', '-q', '-f', REPO, 'main');
console.log('Published ' + fs.readdirSync(out).length + ' files from web/ (Client ID ' + (clientId ? 'pre-filled' : 'not set') + ').');
fs.rmSync(out, { recursive: true, force: true });
