// The fish tank camera: it posts one picture after another, and admins watch them live.
// Only the newest picture is kept, in memory. Nothing is saved.
const express = require('express');

const MAX_FRAME = '300kb';
const MAX_VIEWERS = 5;
const FRESH_MS = 30 * 1000;           // without a picture for this long, the camera counts as offline
const WATCHED_MS = 100;               // the camera's pause between pictures while somebody watches
const IDLE_MS = 5000;                 // and while nobody does
const RECHECK_MS = 10 * 1000;         // how often a viewer's login is checked again
const STUCK_MS = 30 * 1000;           // a viewer that takes no data for this long is dropped

module.exports = function addFishTank(app, { apiKey, sameText, requireAdmin, isAdmin }) {
    let frame = null;
    let frameAt = 0;
    const viewers = new Set();

    const isOnline = () => Date.now() - frameAt < FRESH_MS;

    // Each picture ends with the next boundary, because browsers show a picture only when they see it.
    function show(viewer) {
        if (viewer.res.writableNeedDrain) return; // slow connection: skip this picture
        viewer.sentAt = Date.now();
        viewer.res.write(`Content-Type: image/jpeg\r\nContent-Length: ${frame.length}\r\n\r\n`);
        viewer.res.write(frame);
        viewer.res.write('\r\n--frame\r\n');
    }

    setInterval(() => {
        for (const viewer of viewers) {
            const stuck = viewer.res.writableNeedDrain && Date.now() - viewer.sentAt > STUCK_MS;
            let allowed = false;
            try { allowed = isAdmin(viewer.req); } catch (e) { console.error('Fish tank login check failed:', e.message); }
            if (stuck || !allowed) viewer.res.destroy();
        }
    }, RECHECK_MS).unref();

    // The key is accepted only as a header: addresses end up in the web server's log.
    const requireCamera = (req, res, next) => {
        if (!apiKey) return res.status(503).send('FISHTANK_API_KEY is not set');
        if (!sameText(req.headers['x-api-key'] || '', apiKey)) return res.status(403).send('Forbidden');
        next();
    };

    app.post('/cam/live', requireCamera, express.raw({ type: 'image/jpeg', limit: MAX_FRAME }), (req, res) => {
        const isJpeg = Buffer.isBuffer(req.body) && req.body.length > 3 && req.body[0] === 0xff && req.body[1] === 0xd8;
        if (!isJpeg) return res.status(415).send('Send one JPEG picture');
        frame = req.body;
        frameAt = Date.now();
        viewers.forEach(show);
        res.set('X-Next-Frame-Ms', String(viewers.size ? WATCHED_MS : IDLE_MS)).status(204).end();
    });

    app.get('/api/cam/live/status', requireAdmin, (req, res) => {
        res.set('Cache-Control', 'no-store').json({ online: isOnline() });
    });

    app.get('/api/cam/live', requireAdmin, (req, res) => {
        if (viewers.size >= MAX_VIEWERS) return res.status(503).json({ message: 'Too many people are watching' });
        res.set({
            'Content-Type': 'multipart/x-mixed-replace; boundary=frame',
            'Cache-Control': 'no-store',
            'X-Accel-Buffering': 'no' // Nginx passes each picture on at once
        });
        res.write('--frame\r\n');
        const viewer = { req, res, sentAt: Date.now() };
        viewers.add(viewer);
        res.on('close', () => viewers.delete(viewer));
        res.on('error', () => viewers.delete(viewer));
        if (isOnline()) show(viewer);
    });
};
