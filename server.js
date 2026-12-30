const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const http = require('http'); // For the hit counter
const crypto = require('crypto');
const addFishTank = require('./fishtank.js');
const app = express();

// --- Configuration ---
const PORT = process.env.PORT || 5173;
const API_KEY = process.env.API_KEY; 
const FISHTANK_API_KEY = process.env.FISHTANK_API_KEY;
// Everybody signs in with Google; there are no passwords.
const GOOGLE = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'https://fnhl.ca/auth/google/callback',
    // On the server this is a local Nginx address, because the app may not connect to the internet itself.
    tokenUrl: process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token'
};
// Signs the login cookie. Without it, a restart logs everybody out.
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const UPLOAD_DIR = path.join(__dirname, 'public/uploads');
const DATA_DIR = path.join(__dirname, 'data');

// Ensure directories exist
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Ensure players.json exists
const PLAYERS_FILE = path.join(DATA_DIR, 'players.json');
if (!fs.existsSync(PLAYERS_FILE)) {
    fs.writeFileSync(PLAYERS_FILE, '[]', 'utf-8');
}

// Ensure gamestatus.json exists
const GAME_STATUS_FILE = path.join(DATA_DIR, 'gamestatus.json');
if (!fs.existsSync(GAME_STATUS_FILE)) {
    fs.writeFileSync(GAME_STATUS_FILE, JSON.stringify({ cancelledFor: null, bbqOn: false, message: '', teamsLocked: false }), 'utf-8');
}

// --- Hit Counter Logic (Ported from vite.config.js) ---
const HITS_FILE = path.join(DATA_DIR, 'hits.json');
const HIT_POST_URL = 'http://127.0.0.1:5000/data';
let hitCount = 0;

try {
    if (fs.existsSync(HITS_FILE)) {
        hitCount = JSON.parse(fs.readFileSync(HITS_FILE, 'utf-8')).count || 0;
    } else {
        fs.writeFileSync(HITS_FILE, JSON.stringify({ count: 0 }), 'utf-8');
    }
} catch (e) {
    console.error('Error loading hit count:', e);
}

function saveHitCount() {
    try {
        fs.writeFileSync(HITS_FILE, JSON.stringify({ count: hitCount }, null, 2), 'utf-8');
    } catch (e) { console.error('Error saving hits:', e); }
}

function postHitCount() {
    const payload = JSON.stringify({ sensor_name: "PuckDraftTotalHits", sensor_value: hitCount });
    const req = http.request({
        hostname: '127.0.0.1', port: 5000, path: '/data', method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
    });
    req.on('error', (e) => console.error('Hit post error:', e.message));
    req.write(payload);
    req.end();
}

// Save hits every 60s
setInterval(() => {
    saveHitCount();
}, 60000);

// --- Middleware ---
app.set('trust proxy', 'loopback'); // Nginx says whether the visitor used HTTPS
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Hit Counter Middleware
app.use((req, res, next) => {
    // The fish tank camera and its page ask all the time: they are not visits.
    if (!/^\/(api\/)?cam\/live/.test(req.path)) hitCount++;
    next();
});

// --- Auth Middleware (Smell First) ---
const requireApiKey = (req, res, next) => {
    // Check Query or Headers (Available before body parsing)
    const key = req.query.api_key || req.headers['x-api-key'];
    
    if (!API_KEY) {
        return res.status(500).send('Server Misconfiguration: API_KEY missing');
    }

    if (key === API_KEY) {
        return next(); // Key is good, proceed to upload
    }

    return res.status(403).send('Forbidden: Invalid API Key. Send in URL (?api_key=...) or Header (x-api-key).');
};

// --- Login ---
// The signed cookie holds the ID of a Google account and an expiry date.
const SESSION_COOKIE = 'puckdraft_session';
const SESSION_MS = 365 * 24 * 60 * 60 * 1000;

function sameText(a, b) {
    const hash = (text) => crypto.createHash('sha256').update(String(text)).digest();
    return crypto.timingSafeEqual(hash(a), hash(b));
}

function sign(googleId, expires) {
    return crypto.createHmac('sha256', SESSION_SECRET).update(`google:${googleId}.${expires}`).digest('hex');
}

function readCookie(req, name) {
    const cookie = (req.headers.cookie || '').split(';')
        .map(part => part.trim())
        .find(part => part.startsWith(`${name}=`));
    return cookie ? cookie.slice(name.length + 1) : '';
}

const readPlayers = () => JSON.parse(fs.readFileSync(PLAYERS_FILE, 'utf-8'));

// Which Google account belongs to which player: { googleId: { playerId, email, name } }.
// "admin": true makes the account an admin. It can only be set by hand in the file on the server.
// Kept apart from players.json, which every player can read and save.
const LINKS_FILE = path.join(DATA_DIR, 'google-links.json');
const readLinks = () => fs.existsSync(LINKS_FILE) ? JSON.parse(fs.readFileSync(LINKS_FILE, 'utf-8')) : {};

function saveLinks(links) {
    const temporary = `${LINKS_FILE}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(links, null, 2), { encoding: 'utf-8', mode: 0o600 });
    fs.renameSync(temporary, LINKS_FILE);
}

function linkedPlayer(googleId) {
    const links = readLinks();
    if (!Object.hasOwn(links, googleId)) return null;
    return readPlayers().find(player => player.id === links[googleId].playerId) || null;
}

// { role: 'admin' or 'player', googleId, player }, { role: null, googleId } before
// a name is picked, or null. Looked up each time, so unlinking a name ends its login at once.
function readSession(req) {
    const [who, expires, signature] = readCookie(req, SESSION_COOKIE).split('.');
    if (!signature || !/^\d+$/.test(who)) return null;
    if (!sameText(signature, sign(who, expires)) || !(Number(expires) > Date.now())) return null;
    const player = linkedPlayer(who);
    if (!player) return { role: null, googleId: who, player };
    return { role: readLinks()[who].admin === true ? 'admin' : 'player', googleId: who, player };
}

const sessionRole = (req) => readSession(req)?.role || null;

const requireLogin = (req, res, next) => {
    if (sessionRole(req)) return next();
    res.status(401).json({ message: 'Please log in' });
};

const requireAdmin = (req, res, next) => {
    if (sessionRole(req) === 'admin') return next();
    res.status(403).json({ message: 'Admins only' });
};

const cookieOptions = (req) => ({ httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/' });

function startSession(req, res, who) {
    const expires = Date.now() + SESSION_MS;
    res.cookie(SESSION_COOKIE, `${who}.${expires}.${sign(who, expires)}`, { ...cookieOptions(req), maxAge: SESSION_MS });
}

app.get('/api/me', (req, res) => {
    const session = readSession(req);
    const player = session?.player;
    res.set('Cache-Control', 'no-store').json({
        role: session?.role || null,
        player: player ? { id: player.id, name: player.name } : null,
        mustPickName: Boolean(session && !session.role)
    });
});

app.post('/api/logout', (req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions(req));
    res.json({ message: 'Logged out' });
});

// --- Sign in with Google ---
// This cookie ties Google's answer to the browser that asked: state, nonce and PKCE verifier.
const FLOW_COOKIE = 'puckdraft_google';
const flowCookieOptions = (req) => ({ ...cookieOptions(req), path: '/auth/google' });
const randomText = () => crypto.randomBytes(32).toString('base64url');

app.get('/auth/google', (req, res) => {
    if (!GOOGLE.clientId || !GOOGLE.clientSecret) return res.redirect('/login?error=google');
    // Google always returns to the same host, so the cookie has to be set there (not on www).
    const home = new URL(GOOGLE.redirectUri);
    if (req.headers.host !== home.host) return res.redirect(`${home.origin}/auth/google`);

    const [state, nonce, verifier] = [randomText(), randomText(), randomText()];
    res.cookie(FLOW_COOKIE, `${state}.${nonce}.${verifier}`, { ...flowCookieOptions(req), maxAge: 10 * 60 * 1000 });
    res.set('Cache-Control', 'no-store').redirect('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
        client_id: GOOGLE.clientId,
        redirect_uri: GOOGLE.redirectUri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        nonce,
        code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
        prompt: 'select_account'
    }));
});

// Trades the code for the account's details. The ID token's signature is not checked, because
// it comes straight from Google over HTTPS and never passes through the browser.
async function googleAccount(code, nonce, verifier) {
    const response = await fetch(GOOGLE.tokenUrl, {
        method: 'POST',
        body: new URLSearchParams({
            client_id: GOOGLE.clientId,
            client_secret: GOOGLE.clientSecret,
            redirect_uri: GOOGLE.redirectUri,
            grant_type: 'authorization_code',
            code,
            code_verifier: verifier
        }),
        signal: AbortSignal.timeout(10000)
    });
    const answer = await response.json();
    if (!response.ok) throw new Error(`Google answered ${response.status} ${answer.error}`);

    const account = JSON.parse(Buffer.from(answer.id_token.split('.')[1], 'base64url').toString('utf-8'));
    const valid = ['https://accounts.google.com', 'accounts.google.com'].includes(account.iss)
        && account.aud === GOOGLE.clientId
        && account.exp * 1000 > Date.now()
        && account.nonce === nonce
        && /^\d+$/.test(account.sub);
    if (!valid) throw new Error('Google sent an ID token that is not for this login');
    return account;
}

// Details of accounts that have not picked a name yet. Only in memory: nothing is saved before that.
const newAccounts = new Map();

app.get('/auth/google/callback', async (req, res) => {
    const [state, nonce, verifier] = readCookie(req, FLOW_COOKIE).split('.');
    res.clearCookie(FLOW_COOKIE, flowCookieOptions(req));
    res.set('Cache-Control', 'no-store');
    try {
        if (!verifier || typeof req.query.code !== 'string' || !sameText(req.query.state, state)) {
            return res.redirect('/login?error=google');
        }
        const account = await googleAccount(req.query.code, nonce, verifier);
        startSession(req, res, account.sub);
        if (linkedPlayer(account.sub)) return res.redirect('/');
        if (newAccounts.size >= 1000) newAccounts.delete(newAccounts.keys().next().value);
        newAccounts.set(account.sub, { email: account.email || '', name: account.name || '' });
        res.redirect('/claim');
    } catch (e) {
        console.error('Google sign-in failed:', e.message, e.cause?.code || '');
        res.redirect('/login?error=google');
    }
});

const requireNewAccount = (req, res, next) => {
    const session = readSession(req);
    if (!session) return res.status(401).json({ message: 'Please log in' });
    if (session.role) return res.status(409).json({ message: 'You already have a name.' });
    // After a restart the account's details are gone: sign in with Google again.
    if (!newAccounts.has(session.googleId)) return res.status(401).json({ message: 'Please log in' });
    req.googleId = session.googleId;
    next();
};

function freePlayers() {
    const taken = new Set(Object.values(readLinks()).map(link => link.playerId));
    return readPlayers().filter(player => !taken.has(player.id));
}

// The names nobody has picked yet, for a new Google account.
app.get('/api/free-names', requireNewAccount, (req, res) => {
    try {
        res.json(freePlayers().map(({ id, name, position }) => ({ id, name, position })));
    } catch (e) {
        res.status(500).json({ message: 'Error reading player data' });
    }
});

app.post('/api/claim', requireNewAccount, (req, res) => {
    try {
        const player = freePlayers().find(({ id }) => id === req.body?.playerId);
        if (!player) return res.status(409).json({ message: 'That name is taken. Pick another, or ask an admin.' });
        const links = readLinks();
        links[req.googleId] = { playerId: player.id, ...newAccounts.get(req.googleId) };
        saveLinks(links);
        newAccounts.delete(req.googleId);
        res.json({ id: player.id, name: player.name });
    } catch (e) {
        console.error('Error saving a Google link:', e.message);
        res.status(500).json({ message: 'Error saving your name' });
    }
});

app.get('/api/google-links', requireAdmin, (req, res) => {
    try {
        res.json(Object.values(readLinks()));
    } catch (e) {
        res.status(500).json({ message: 'Error reading Google links' });
    }
});

app.post('/api/google-links/unlink', requireAdmin, (req, res) => {
    try {
        const links = readLinks();
        saveLinks(Object.fromEntries(Object.entries(links).filter(([, link]) => link.playerId !== req.body?.playerId)));
        res.json({ message: 'Unlinked' });
    } catch (e) {
        console.error('Error unlinking:', e.message);
        res.status(500).json({ message: 'Error unlinking' });
    }
});

// Everything below needs a login, except the camera's own upload address.
app.use(['/api', '/uploads'], requireLogin);

// --- Camera Upload Endpoint ---
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // Get device name from body (sanitize it)
        let name = req.body.name || 'unknown';
        name = name.replace(/[^a-zA-Z0-9-_]/g, ''); 
        
        // Get current date for folder structure (YYYY-MM-DD)
        const date = new Date().toISOString().split('T')[0];
        
        // Create directory: public/uploads/{name}/{date}
        const deviceDir = path.join(UPLOAD_DIR, name, date);

        if (!fs.existsSync(deviceDir)) {
            fs.mkdirSync(deviceDir, { recursive: true });
        }
        
        cb(null, deviceDir);
    },
    filename: (req, file, cb) => {
        // Filename is just the timestamp
        const filename = `${Date.now()}${path.extname(file.originalname)}`;
        cb(null, filename);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed!'), false);
        }
    }
});

// Protect route with requireApiKey BEFORE upload.single
app.post('/cam', requireApiKey, upload.single('imageFile'), (req, res) => {
    if (!req.file) return res.status(400).send('No file uploaded.');
    
    console.log(`Received image from ${req.body.name || 'unknown'}: ${req.file.filename}`);
    res.send('Upload successful');
});

// --- Fish tank, live and for admins only ---
addFishTank(app, {
    apiKey: FISHTANK_API_KEY,
    sameText,
    requireAdmin,
    isAdmin: (req) => sessionRole(req) === 'admin'
});

// 5. Camera Images API
app.get('/api/cam/images', (req, res) => {
    try {
        if (!fs.existsSync(UPLOAD_DIR)) {
            return res.json({});
        }

        const devices = fs.readdirSync(UPLOAD_DIR).filter(f => fs.statSync(path.join(UPLOAD_DIR, f)).isDirectory());
        const result = {};

        devices.forEach(device => {
            result[device] = {};
            const devicePath = path.join(UPLOAD_DIR, device);
            const dates = fs.readdirSync(devicePath).filter(f => fs.statSync(path.join(devicePath, f)).isDirectory());

            dates.forEach(date => {
                result[device][date] = [];
                const datePath = path.join(devicePath, date);
                const files = fs.readdirSync(datePath);

                files.forEach(file => {
                    if (file.match(/\.(jpg|jpeg|png|gif)$/i)) {
                        // timestamp is the filename without extension
                        const timestamp = parseInt(file.split('.')[0]);
                        if (!isNaN(timestamp)) {
                            result[device][date].push({
                                url: `/uploads/${device}/${date}/${file}`,
                                timestamp: timestamp,
                                filename: file
                            });
                        }
                    }
                });
                
                // Sort by timestamp
                result[device][date].sort((a, b) => a.timestamp - b.timestamp);
            });
        });

        res.json(result);
    } catch (e) {
        console.error("Error listing images:", e);
        res.status(500).json({ message: 'Error listing images' });
    }
});

// --- API Endpoints (Ported from vite.config.js) ---

// 1. Players API
app.get('/api/players', (req, res) => {
    try {
        const data = fs.readFileSync(PLAYERS_FILE, 'utf-8');
        res.header('Content-Type', 'application/json').send(data);
    } catch (e) {
        res.status(500).json({ message: 'Error reading player data' });
    }
});

app.post('/api/players', requireAdmin, (req, res) => {
    try {
        fs.writeFileSync(PLAYERS_FILE, JSON.stringify(req.body, null, 2), 'utf-8');
        res.json({ message: 'Players saved successfully' });
    } catch (e) {
        res.status(500).json({ message: 'Error saving player data' });
    }
});

const savePlayers = (players) => fs.writeFileSync(PLAYERS_FILE, JSON.stringify(players, null, 2), 'utf-8');
const isIn = (player) => player.active !== false; // Same default as in App.vue
const isGoalie = (player) => player.position === 'G';

// What players may change themselves: whether they are in, or on the waitlist. Same limits as in Home.vue.
const MAX_SKATERS = 20;
const MAX_GOALIES = 2;
app.post('/api/me/status', (req, res) => {
    const { active, waitlisted } = req.body || {};
    if (typeof active !== 'boolean' || typeof waitlisted !== 'boolean') return res.status(422).json({ message: 'Invalid status' });
    try {
        const players = readPlayers();
        const me = players.find(player => player.id === readSession(req).player.id);
        const sameKind = players.filter(player => isIn(player) && isGoalie(player) === isGoalie(me)).length;
        if (active && !isIn(me) && sameKind >= (isGoalie(me) ? MAX_GOALIES : MAX_SKATERS)) {
            return res.status(409).json({ message: 'The roster is full.' });
        }
        me.active = active;
        me.waitlisted = waitlisted && !active;
        savePlayers(players);
        res.json({ active: me.active, waitlisted: me.waitlisted });
    } catch (e) {
        res.status(500).json({ message: 'Error saving your status' });
    }
});

// A vote in "Top Pick?".
app.post('/api/pick', (req, res) => {
    const { winnerId, loserId } = req.body || {};
    try {
        const players = readPlayers();
        const winner = players.find(player => player.id === winnerId);
        const loser = players.find(player => player.id === loserId);
        if (!winner || !loser || winner === loser || isGoalie(winner) !== isGoalie(loser)) {
            return res.status(422).json({ message: 'Invalid vote' });
        }
        winner.wins = (winner.wins || 0) + 1;
        loser.losses = (loser.losses || 0) + 1;
        savePlayers(players);
        res.json({ message: 'Vote saved' });
    } catch (e) {
        res.status(500).json({ message: 'Error saving vote' });
    }
});

// 2. Game Status API
app.get('/api/gamestatus', (req, res) => {
    try {
        const data = fs.readFileSync(GAME_STATUS_FILE, 'utf-8');
        res.header('Content-Type', 'application/json').send(data);
    } catch (e) {
        res.status(500).json({ message: 'Error reading game status' });
    }
});

app.post('/api/gamestatus', requireAdmin, (req, res) => {
    try {
        fs.writeFileSync(GAME_STATUS_FILE, JSON.stringify(req.body, null, 2), 'utf-8');
        res.json({ message: 'Game status saved' });
    } catch (e) {
        res.status(500).json({ message: 'Error saving game status' });
    }
});

// The only file names the teams API may open, such as 51.teams.json.
const TEAMS_FILE = /^\d{1,4}\.teams\.json$/;

// 3. Previous Games API
app.get('/api/previous-games', (req, res) => {
    try {
        const files = fs.readdirSync(DATA_DIR);
        const teamFiles = files.filter(file => TEAMS_FILE.test(file));
        res.json(teamFiles);
    } catch (e) {
        res.status(500).json({ message: 'Error reading game files' });
    }
});

// 4. Teams API
app.get('/api/teams', (req, res) => {
    const filename = req.query.filename;
    if (typeof filename !== 'string' || !TEAMS_FILE.test(filename)) return res.status(400).json({ message: 'Invalid filename' });
    
    const filePath = path.join(DATA_DIR, filename);
    if (fs.existsSync(filePath)) {
        res.header('Content-Type', 'application/json').send(fs.readFileSync(filePath, 'utf-8'));
    } else {
        res.status(404).json({ message: 'Teams file not found' });
    }
});

app.post('/api/teams', (req, res) => {
    const { filename, teams, score, vote } = req.body || {};
    if (typeof filename !== 'string' || !TEAMS_FILE.test(filename)) return res.status(400).json({ message: 'Invalid filename' });
    
    // Players may only vote; the teams and the score are for admins.
    if ((teams || score) && sessionRole(req) !== 'admin') return res.status(403).json({ message: 'Admins only' });

    const filePath = path.join(DATA_DIR, filename);
    
    try {
        if (teams) {
            fs.writeFileSync(filePath, JSON.stringify(teams, null, 2), 'utf-8');
            res.json({ message: 'Teams saved successfully' });
        } else if (score || vote) {
            if (!fs.existsSync(filePath)) return res.status(404).json({ message: 'Game file not found' });
            
            const gameData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
            
            if (score) {
                gameData.scoreLight = typeof score.light === 'number' ? score.light : gameData.scoreLight;
                gameData.scoreDark = typeof score.dark === 'number' ? score.dark : gameData.scoreDark;
                fs.writeFileSync(filePath, JSON.stringify(gameData, null, 2), 'utf-8');
                res.json({ message: 'Score saved' });
            } else if (vote) {
                if (vote === 'Light') gameData.votesLight = (gameData.votesLight || 0) + 1;
                else if (vote === 'Dark') gameData.votesDark = (gameData.votesDark || 0) + 1;
                fs.writeFileSync(filePath, JSON.stringify(gameData, null, 2), 'utf-8');
                res.json({ message: 'Vote saved', votesLight: gameData.votesLight, votesDark: gameData.votesDark });
            }
        } else {
            res.status(400).json({ message: 'Invalid request body' });
        }
    } catch (e) {
        res.status(500).json({ message: 'Error processing request' });
    }
});

// --- Public pages, readable without a login ---
const page = (name) => (req, res) => res.sendFile(path.join(__dirname, 'dist', `${name}.html`));
app.get('/privacy', page('privacy'));
app.get('/terms', page('terms'));
// The front page is the app for people who are logged in, and an introduction for everybody else.
app.get('/', (req, res) => {
    res.set('Cache-Control', 'private, no-cache');
    page(sessionRole(req) ? 'index' : 'welcome')(req, res);
});

// --- Serve Vue App (Production) ---
app.use(express.static(path.join(__dirname, 'dist')));
app.use('/uploads', express.static(path.join(__dirname, 'public/uploads')));

// Handle client-side routing
app.get(/.*/, (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

// --- Start Server ---
app.listen(PORT, () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
});