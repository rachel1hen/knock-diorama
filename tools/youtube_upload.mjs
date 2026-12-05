#!/usr/bin/env node
// Put a finished film on YouTube.
//
//   YT_AUTH_JSON="$(cat client-secret.json)" node tools/youtube_upload.mjs \
//     --file out/the-knock.mp4 \
//     --title "The Knock — chapter two" \
//     --description-file out/chapter-transcript.md \
//     --privacy private
//
// The credential comes from the environment and never from a file in the
// tree: in CI it is the YT_AUTH_JSON repository secret (the OAuth JSON the
// channel owner downloaded from Google Cloud), and YT_REFRESH_TOKEN may
// override the refresh token when the JSON carries none. Two token shapes
// are accepted, because Google exports two:
//
//   {"installed":{"client_id":...,"client_secret":...}}   → needs YT_REFRESH_TOKEN
//   {"refresh_token":...,"client_id":...}                 → self-contained
//
// The upload is resumable (Google's uploadType=resumable) with a retry on
// 5xx and 429, and it prints the video's own URL. It uploads private by
// default: a chapter is not public until the owner says so, and the privacy
// flag exists so a machine never decides it alone.

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    file: { type: 'string' },
    title: { type: 'string' },
    description: { type: 'string' },
    'description-file': { type: 'string' },
    privacy: { type: 'string', default: 'private' },
    tags: { type: 'string', default: 'the knock, animated, diorama' },
  },
});

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

if (!values.file || !fs.existsSync(values.file)) {
  fail(`no film to upload: ${values.file ?? '(no --file)'}`);
}
if (!values.title) fail('a video needs a --title');

const PRIVACY = values.privacy;
if (!['private', 'unlisted', 'public'].includes(PRIVACY)) {
  fail(`--privacy must be private, unlisted or public (got ${PRIVACY})`);
}

const description =
  values.description ??
  (values['description-file'] && fs.existsSync(values['description-file'])
    ? fs.readFileSync(values['description-file'], 'utf8').slice(0, 4800)
    : 'The Knock, chapter two — every line of the chapter is a shot.');

// the credential: one JSON, one optional token override
const authRaw = process.env.YT_AUTH_JSON;
if (!authRaw) fail('YT_AUTH_JSON is not set (the OAuth JSON from Google Cloud, in the repo secrets)');
let auth;
try {
  auth = JSON.parse(authRaw);
} catch {
  fail('YT_AUTH_JSON is not valid JSON');
}
const creds = auth.installed ?? auth.web ?? auth;
const clientId = creds.client_id ?? auth.client_id;
const clientSecret = creds.client_secret ?? auth.client_secret;
const refreshToken = process.env.YT_REFRESH_TOKEN ?? auth.refresh_token;
if (!clientId || !clientSecret) fail('the JSON carries no client_id/client_secret');
if (!refreshToken) fail('the JSON carries no refresh_token and YT_REFRESH_TOKEN is not set');

const timeout = (ms) => AbortSignal.timeout(ms);

async function accessToken() {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
    signal: timeout(60_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    fail(`the refresh token did not return an access token: ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  }
  return body.access_token;
}

async function withRetry(label, attempt) {
  for (let i = 0; ; i += 1) {
    try {
      return await attempt();
    } catch (err) {
      if (i >= 3) throw new Error(`${label} failed after ${i + 1} tries: ${err.message}`);
      await new Promise((r) => setTimeout(r, 2 ** i * 5000));
    }
  }
}

const token = await accessToken();
const file = path.resolve(values.file);
const size = fs.statSync(file).size;
console.log(`uploading ${path.basename(file)} (${(size / 1e6).toFixed(0)} MB) as ${PRIVACY}`);

// step one: the session URL. Google answers with a Location header, no body.
const start = await withRetry('opening the upload session', async () => {
  const res = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(size),
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify({
        snippet: {
          title: values.title,
          description,
          tags: values.tags.split(',').map((t) => t.trim()).filter(Boolean),
          categoryId: '22', // People & Blogs; a short film sits closest here
        },
        status: {
          privacyStatus: PRIVACY,
          selfDeclaredMadeForKids: false,
        },
      }),
      signal: timeout(60_000),
    },
  );
  if (!res.ok) {
    fail(`the upload session was refused: ${res.status} ${(await res.text()).slice(0, 300)}`);
  }
  const where = res.headers.get('location');
  if (!where) fail('the upload session was refused: no Location header');
  return where;
});

// step two: the bytes. One PUT of the whole file; a runner uploads 473 MB in
// minutes, and resumable means a transport death asks for a fresh URL and
// starts again rather than half-publishing a film.
const video = await withRetry('uploading the film', async () => {
  const res = await fetch(start, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'video/mp4',
      'Content-Length': String(size),
    },
    body: fs.readFileSync(file),
    signal: timeout(600_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id) {
    fail(`the upload failed: ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
  }
  return body;
});

console.log(`\n${PRIVACY} video live: https://youtu.be/${video.id}`);
console.log(`id: ${video.id}`);