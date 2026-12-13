// Contract for a disposable, genuine Storage API behind the local Supabase gateway.
// Synthetic JWTs and paths are provided by the fixture setup; nothing is printed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const qa = JSON.parse(readFileSync(0, 'utf8'));
const origin = new URL(qa.origin);
assert.equal(origin.protocol, 'http:');
assert.ok(['127.0.0.1', '[::1]', 'localhost'].includes(origin.hostname), 'isolated loopback only');
assert.equal(origin.href, origin.origin + '/');
const endpoint = new URL('/storage/v1/', origin);
const headers = (jwt) => ({ apikey: qa.anonKey, Authorization: 'Bearer ' + jwt });
const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');
const urls = {};
const ttl = 5;
let checked = 0;

async function sign(object, jwt, allowed) {
  const r = await fetch(new URL('object/sign/' + encodePath(object), endpoint), {
    redirect: 'error',
    method: 'POST',
    headers: { ...headers(jwt), 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: ttl })
  });
  if (!allowed) {
    assert.ok([400, 401, 403, 404].includes(r.status), 'private signing must refuse unauthorized object');
    assert.ok(!(await r.json()).signedURL, 'refusal must not return a signed URL');
    checked++;
    return null;
  }
  assert.equal(r.status, 200, 'authorized signing succeeds');
  const { signedURL } = await r.json();
  const url = new URL(signedURL.startsWith('/storage/v1/') ? signedURL : signedURL.startsWith('/object/') ? 'storage/v1'+signedURL : signedURL, origin);
  assert.equal(url.origin, origin.origin);
  assert.ok(url.pathname.startsWith('/storage/v1/object/sign/'));
  checked++;
  return url;
}
async function bytes(url, expected, allowed = true) {
  const r = await fetch(url, { redirect: 'error' });
  if (allowed) {
    assert.equal(r.status, 200, 'download succeeds');
    assert.equal(await r.text(), expected, 'download is exact synthetic bytes');
  } else {
    assert.ok([400, 401, 403, 404].includes(r.status), 'expired or unsigned download denies bytes');
  }
  checked++;
}

for (const fixture of qa.linkedObjects) {
  for (const key of ['training', 'review']) {
    const url = await sign(fixture.path, qa.jwt[key], true);
    await bytes(url, fixture.body);
    urls[fixture.path] = url;
  }
  await sign(fixture.path, qa.jwt.outside, false);
  const direct = new URL('object/public/' + encodePath(fixture.path), endpoint);
  await bytes(direct, fixture.body, false);
}
for (const fixture of qa.restrictedObjects) {
  await sign(fixture, qa.jwt.review, false);
}
for (const fixture of qa.linkedObjects) {
  await sign(fixture.path, qa.jwt.revoked, false);
}
await new Promise((done) => setTimeout(done, 6100));
for (const [path, url] of Object.entries(urls)) {
  await bytes(url, path, false);
}
console.log(`PASS ${checked} genuine Supabase Storage HTTP checks`);
