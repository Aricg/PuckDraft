// Runs the real server.js on a copy of the app's files with made-up accounts.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PORT = 5391;
const SITE = `http://127.0.0.1:${PORT}`;
const root = path.join(__dirname, '..');
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8]), crypto.randomBytes(20000), Buffer.from([0xff, 0xd9])]);
const env = { ...process.env, PORT, SESSION_SECRET: 'test-session', API_KEY: 'test-rink', FISHTANK_API_KEY: 'test-tank' };
let folder, server;

const cookie = (id, expires = Date.now() + 60000) => {
    const signature = crypto.createHmac('sha256', env.SESSION_SECRET).update(`google:${id}.${expires}`).digest('hex');
    return { cookie: `puckdraft_session=${id}.${expires}.${signature}` };
};
const ADMIN = cookie('1'), PLAYER = cookie('2');
const links = (admin) => fs.writeFileSync(path.join(folder, 'data/google-links.json'), JSON.stringify({
    1: { playerId: 'a', admin }, 2: { playerId: 'b' }
}));
const post = (headers = {}, body = JPEG) => fetch(`${SITE}/cam/live`, {
    method: 'POST', headers: { 'content-type': 'image/jpeg', 'x-api-key': 'test-tank', ...headers }, body
});

before(async () => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'puckdraft-test-'));
    for (const file of ['server.js', 'fishtank.js']) fs.copyFileSync(path.join(root, file), path.join(folder, file));
    fs.symlinkSync(fs.realpathSync(path.join(root, 'node_modules')), path.join(folder, 'node_modules'));
    fs.mkdirSync(path.join(folder, 'data'));
    fs.writeFileSync(path.join(folder, 'data/players.json'), JSON.stringify([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]));
    links(true);
    server = spawn(process.execPath, ['server.js'], { cwd: folder, env, stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((resolve, reject) => {
        server.stdout.on('data', (text) => String(text).includes('Server running') && resolve());
        server.on('exit', () => reject(new Error('server.js stopped')));
    });
});

after(() => {
    server.kill();
    fs.rmSync(folder, { recursive: true });
});

test('only admins reach the stream and its status', async () => {
    for (const address of ['/api/cam/live', '/api/cam/live/status']) {
        assert.equal((await fetch(SITE + address)).status, 401);
        assert.equal((await fetch(SITE + address, { headers: PLAYER })).status, 403);
        assert.equal((await fetch(SITE + address, { headers: cookie('1', Date.now() - 1) })).status, 401);
    }
    const status = await fetch(`${SITE}/api/cam/live/status`, { headers: ADMIN });
    assert.deepEqual(await status.json(), { online: false });
});

test('the camera needs its own key, in the header', async () => {
    assert.equal((await post({ 'x-api-key': '' })).status, 403);
    assert.equal((await post({ 'x-api-key': 'test-rink' })).status, 403);
    const inAddress = await fetch(`${SITE}/cam/live?api_key=test-tank`, { method: 'POST', body: JPEG });
    assert.equal(inAddress.status, 403);
});

test('only JPEG pictures of a sensible size are accepted', async () => {
    assert.equal((await post({}, Buffer.from('hello'))).status, 415);
    assert.equal((await post({ 'content-type': 'text/html' })).status, 415);
    assert.equal((await post({}, Buffer.alloc(400 * 1024, 0xff))).status, 413);
});

test('an admin sees each picture, and the camera hears when somebody watches', async () => {
    const idle = await post();
    assert.equal(idle.status, 204);
    assert.equal(idle.headers.get('x-next-frame-ms'), '5000');

    const stop = new AbortController();
    const stream = await fetch(`${SITE}/api/cam/live`, { headers: ADMIN, signal: stop.signal });
    assert.equal(stream.status, 200);
    assert.match(stream.headers.get('content-type'), /multipart\/x-mixed-replace; boundary=frame/);
    const watched = await post();
    assert.equal(watched.headers.get('x-next-frame-ms'), '100');

    const reader = stream.body.getReader();
    let got = Buffer.alloc(0);
    while (got.length < 2 * JPEG.length) got = Buffer.concat([got, (await reader.read()).value]);
    const first = got.indexOf(JPEG);
    assert.ok(first > 0);
    assert.ok(got.indexOf(JPEG, first + 1) > first);

    stop.abort();
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal((await post()).headers.get('x-next-frame-ms'), '5000');
});

test('a stream ends when its viewer stops being an admin', { timeout: 20000 }, async () => {
    const stream = await fetch(`${SITE}/api/cam/live`, { headers: ADMIN });
    links(false);
    try {
        await assert.rejects(async () => { for await (const _ of stream.body); });
    } finally {
        links(true);
    }
});

test('nothing is saved, and the rink camera works as before', async () => {
    const uploads = path.join(folder, 'public/uploads');
    assert.deepEqual(fs.readdirSync(uploads), []);

    const form = new FormData();
    form.append('name', 'rink');
    form.append('imageFile', new Blob([JPEG], { type: 'image/jpeg' }), 'capture.jpg');
    assert.equal((await fetch(`${SITE}/cam?api_key=test-rink`, { method: 'POST', body: form })).status, 200);
    const images = await (await fetch(`${SITE}/api/cam/images`, { headers: PLAYER })).json();
    const [[picture]] = Object.values(images.rink);
    assert.equal((await fetch(SITE + picture.url, { headers: PLAYER })).status, 200);
    assert.equal((await fetch(SITE + picture.url)).status, 401);
});
