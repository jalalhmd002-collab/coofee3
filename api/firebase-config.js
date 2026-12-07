const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const ipHits = new Map();

function getClientIp(req) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
    }
    return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
    const now = Date.now();
    // Prune expired entries occasionally to bound memory usage.
    if (ipHits.size > 1000) {
        for (const [key, entry] of ipHits.entries()) {
            if (now > entry.resetAt) ipHits.delete(key);
        }
    }
    const existing = ipHits.get(ip);
    if (!existing || now > existing.resetAt) {
        ipHits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
        return false;
    }
    existing.count += 1;
    return existing.count > RATE_LIMIT_MAX_REQUESTS;
}

module.exports = function handler(req, res) {
    if (req.method !== 'GET') {
        res.setHeader('Allow', 'GET');
        return res.status(405).json({ error: 'Method Not Allowed' });
    }

    const clientIp = getClientIp(req);
    if (isRateLimited(clientIp)) {
        return res.status(429).json({ error: 'Too Many Requests' });
    }

    const apiKey = process.env.FIREBASE_API_KEY || '';
    const projectId = process.env.FIREBASE_PROJECT_ID || '';
    if (!apiKey || !projectId) {
        return res.status(503).json({ error: 'Firebase not configured' });
    }

    const config = {
        apiKey,
        authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
        projectId,
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || '',
        messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || '',
        appId: process.env.FIREBASE_APP_ID || ''
    };

    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.status(200).json(config);
};
