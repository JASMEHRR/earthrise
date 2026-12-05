#!/usr/bin/env node
/* Builds dist/Earthrise.cmd: ONE file that runs Earthrise on any Windows PC with nothing installed.
   Double-clicking it unpacks the web app to %LOCALAPPDATA%\Earthrise\web, serves it at http://127.0.0.1:5173/
   (already a registered Spotify redirect address) with a small PowerShell server, and opens the browser.
   The Spotify Client ID (and the YouTube key, if set) come from .env and are pre-filled on first run.
   Usage: node tools/make-windows-file.js */
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const env = fs.existsSync(path.join(root, '.env')) ? fs.readFileSync(path.join(root, '.env'), 'utf8') : '';
const pick = (name, re) => { const m = new RegExp('^\\s*' + name + '\\s*=\\s*(\\S+)\\s*$', 'm').exec(env); return m && re.test(m[1]) ? m[1] : ''; };
const clientId = pick('SPOTIFY_CLIENT_ID', /^[0-9a-fA-F]{32}$/);
const ytKey = pick('YOUTUBE_API_KEY', /^AIza[0-9A-Za-z_-]{35}$/);
if (!clientId) { console.error('SPOTIFY_CLIENT_ID is missing from .env, so the file would ask for it on first run.'); }

const webDir = path.join(root, 'web');
const files = fs.readdirSync(webDir).filter(f => /\.(html|js|css|png|svg|ico|webp|jpg)$/i.test(f));
if (files.indexOf('index.html') < 0) { console.error('web/index.html not found'); process.exit(1); }

// Pre-fill only when this browser has nothing saved yet, so a key typed in the app is never overwritten.
const prefill = '<script>try{' +
  (clientId ? "if(!localStorage.getItem('er.clientId'))localStorage.setItem('er.clientId'," + JSON.stringify(JSON.stringify(clientId)) + ');' : '') +
  (ytKey ? "if(!localStorage.getItem('er.ytKey'))localStorage.setItem('er.ytKey'," + JSON.stringify(JSON.stringify(ytKey)) + ');' : '') +
  '}catch(e){}</script>\n';

const fileLines = files.map(f => {
  let buf = fs.readFileSync(path.join(webDir, f));
  if (f === 'index.html') buf = Buffer.from(buf.toString('utf8').replace('<script src="app.js"></script>', prefill + '<script src="app.js"></script>'), 'utf8');
  return '#FILE ' + f + ' ' + buf.toString('base64');
});

// Part 1 is read by cmd.exe; it hands the rest of this same file to PowerShell. The marker is built from two
// halves on the command line, so the split finds only the real marker line below.
const cmdPart = [
  '@echo off',
  'title Earthrise',
  'echo Starting Earthrise. Keep this window open while you use it; close it to stop.',
  'powershell -NoProfile -ExecutionPolicy Bypass -Command "$f=\'%~f0\'; iex ((Get-Content -LiteralPath $f -Raw) -split (\'#PS_\'+\'START#\'),2)[1]"',
  'if errorlevel 1 pause',
  'exit /b',
  '#PS_START#'
];

const psPart = fs.readFileSync(path.join(__dirname, 'earthrise-server.ps1'), 'utf8');

const out = cmdPart.join('\r\n') + '\r\n' + psPart.replace(/\r?\n/g, '\r\n') + '\r\n' + fileLines.join('\r\n') + '\r\n';
const dest = path.join(root, 'dist', 'Earthrise.cmd');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, out);
console.log('Wrote ' + dest + ' (' + Math.round(out.length / 1024) + ' KB, ' + files.length + ' web files, Client ID ' + (clientId ? 'pre-filled' : 'missing') + ', YouTube key ' + (ytKey ? 'pre-filled' : 'not set') + ')');
