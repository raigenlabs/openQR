import fs from 'node:fs';
import path from 'node:path';

const OWNER = 'raigenlabs';
const REPO = 'openQR';
const STATS_DIR = path.join(process.cwd(), 'assets', 'github-stats');
const HISTORY_JSON = path.join(STATS_DIR, 'star-history.json');
const STARGAZERS_SVG = path.join(STATS_DIR, 'stargazers.svg');
const HISTORY_LIGHT_SVG = path.join(STATS_DIR, 'star-history.svg');
const HISTORY_DARK_SVG = path.join(STATS_DIR, 'star-history-dark.svg');

const TOKEN = process.env.GITHUB_TOKEN || '';

function apiHeaders() {
    const headers = {
        Accept: 'application/vnd.github+json',
        'User-Agent': `${OWNER}-${REPO}-stargazers-bot`
    };
    if (TOKEN) {
        headers.Authorization = `Bearer ${TOKEN}`;
    }
    return headers;
}

function escapeXml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

async function fetchRepoInfo() {
    const res = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}`, {
        headers: apiHeaders()
    });
    if (!res.ok) {
        throw new Error(`GitHub repo API failed: ${res.status} ${res.statusText}`);
    }
    return res.json();
}

async function fetchAllStargazers() {
    const stargazers = [];
    let page = 1;
    const perPage = 100;

    while (page <= 10) {
        const url = `https://api.github.com/repos/${OWNER}/${REPO}/stargazers?per_page=${perPage}&page=${page}`;
        const res = await fetch(url, { headers: apiHeaders() });
        if (!res.ok) {
            throw new Error(`GitHub stargazers API failed on page ${page}: ${res.status}`);
        }
        const batch = await res.json();
        if (!Array.isArray(batch) || batch.length === 0) break;
        stargazers.push(...batch);
        if (batch.length < perPage) break;
        page += 1;
    }

    return stargazers;
}

async function fetchAvatarDataUri(avatarUrl) {
    try {
        const sep = avatarUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${avatarUrl}${sep}s=64`);
        if (!res.ok) return null;
        const mime = res.headers.get('content-type') || 'image/png';
        const buf = Buffer.from(await res.arrayBuffer());
        return `data:${mime};base64,${buf.toString('base64')}`;
    } catch (_) {
        return null;
    }
}

async function buildStargazersSvg(stargazers, totalStars) {
    const maxDisplayed = 48;
    const displayed = stargazers.slice(0, maxDisplayed);
    const cols = 12;
    const size = 44;
    const gap = 12;
    const padX = 24;
    const headerH = 52;
    const padBottom = 24;
    const rows = Math.max(1, Math.ceil(displayed.length / cols));
    const width = padX * 2 + cols * size + (cols - 1) * gap;
    const height = headerH + rows * size + (rows - 1) * gap + padBottom;

    const avatars = await Promise.all(
        displayed.map(async (user) => ({
            login: user.login || 'user',
            dataUri: user.avatar_url ? await fetchAvatarDataUri(user.avatar_url) : null
        }))
    );

    const defs = avatars
        .map((u, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const cx = padX + col * (size + gap) + size / 2;
            const cy = headerH + row * (size + gap) + size / 2;
            return `<clipPath id="av-${i}"><circle cx="${cx}" cy="${cy}" r="${size / 2}"/></clipPath>`;
        })
        .join('');

    const items = avatars
        .map((u, i) => {
            const col = i % cols;
            const row = Math.floor(i / cols);
            const x = padX + col * (size + gap);
            const y = headerH + row * (size + gap);
            const cx = x + size / 2;
            const cy = y + size / 2;
            const initial = escapeXml((u.login[0] || '?').toUpperCase());

            if (u.dataUri) {
                return `<g><title>@${escapeXml(u.login)}</title><circle cx="${cx}" cy="${cy}" r="${size / 2 + 1}" fill="#2563EB" opacity="0.2"/><image href="${u.dataUri}" x="${x}" y="${y}" width="${size}" height="${size}" clip-path="url(#av-${i})"/></g>`;
            }
            return `<g><title>@${escapeXml(u.login)}</title><circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="#1B1B1B"/><text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="14" font-weight="600" fill="#FFFFFF">${initial}</text></g>`;
        })
        .join('');

    const remaining = totalStars > displayed.length ? ` (+${totalStars - displayed.length} more)` : '';

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Stargazers of ${OWNER}/${REPO}">
  <defs>${defs}</defs>
  <rect width="${width}" height="${height}" rx="16" fill="#FBFBFB" stroke="#DCDCD9" stroke-width="1"/>
  <text x="${padX}" y="32" font-family="system-ui,-apple-system,sans-serif" font-size="14" font-weight="600" fill="#1C1C1C">${OWNER}/${REPO} Stargazers</text>
  <text x="${width - padX}" y="32" text-anchor="end" font-family="system-ui,-apple-system,sans-serif" font-size="13" font-weight="600" fill="#2563EB">★ ${totalStars}${escapeXml(remaining)}</text>
  ${items || `<text x="${width / 2}" y="${headerH + 26}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="13" fill="#707070">No stargazers yet — be the first to star!</text>`}
</svg>
`;
}

function loadHistory() {
    if (!fs.existsSync(HISTORY_JSON)) {
        return [];
    }
    try {
        const raw = fs.readFileSync(HISTORY_JSON, 'utf8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return parsed.filter((p) => p && typeof p.date === 'string' && typeof p.stars === 'number');
        }
    } catch (_) {
        // Keep empty if corrupted
    }
    return [];
}

function updateHistory(history, todayStr, stars) {
    const next = history.slice();
    const existingIdx = next.findIndex((p) => p.date === todayStr);
    if (existingIdx >= 0) {
        next[existingIdx] = { date: todayStr, stars };
    } else {
        next.push({ date: todayStr, stars });
    }
    next.sort((a, b) => a.date.localeCompare(b.date));
    return next;
}

function buildStarHistorySvg(history, theme) {
    const isDark = theme === 'dark';
    const bg = isDark ? '#181817' : '#FBFBFB';
    const border = isDark ? '#2E2E2C' : '#DCDCD9';
    const text = isDark ? '#F2F2F0' : '#1C1C1C';
    const muted = isDark ? '#9E9E9A' : '#707070';
    const grid = isDark ? '#2A2A28' : '#EEEEEC';
    const accent = isDark ? '#60A5FA' : '#2563EB';
    const areaFill = isDark ? 'rgba(96, 165, 250, 0.14)' : 'rgba(37, 99, 235, 0.10)';

    const width = 760;
    const height = 300;
    const padL = 56;
    const padR = 28;
    const padT = 56;
    const padB = 44;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const points = history.length > 0 ? history : [{ date: new Date().toISOString().slice(0, 10), stars: 0 }];
    const maxStars = Math.max(5, ...points.map((p) => p.stars));
    const yTicks = 4;

    const gridLines = Array.from({ length: yTicks + 1 }, (_, i) => {
        const val = Math.round((maxStars / yTicks) * i);
        const y = padT + plotH - (plotH * i) / yTicks;
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="${grid}" stroke-width="1"/>
  <text x="${padL - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-family="system-ui,-apple-system,sans-serif" font-size="11" fill="${muted}">${val}</text>`;
    }).join('\n  ');

    const coords = points.map((p, idx) => {
        const x = points.length === 1
            ? padL + plotW / 2
            : padL + (plotW * idx) / (points.length - 1);
        const y = padT + plotH - (p.stars / maxStars) * plotH;
        return { x, y, date: p.date, stars: p.stars };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPath = coords.length > 1
        ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
        : '';

    const xLabelIndices = coords.length <= 4
        ? coords.map((_, i) => i)
        : [0, Math.floor((coords.length - 1) / 2), coords.length - 1];

    const xLabels = [...new Set(xLabelIndices)]
        .map((idx) => `<text x="${coords[idx].x.toFixed(1)}" y="${height - 16}" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-size="11" fill="${muted}">${escapeXml(coords[idx].date)}</text>`)
        .join('\n  ');

    const dots = coords
        .map((c) => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="${accent}" stroke="${bg}" stroke-width="2"><title>${escapeXml(c.date)}: ${c.stars} stars</title></circle>`)
        .join('\n  ');

    const latest = points[points.length - 1];

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Star history of ${OWNER}/${REPO}">
  <rect width="${width}" height="${height}" rx="16" fill="${bg}" stroke="${border}" stroke-width="1"/>
  <text x="${padL}" y="30" font-family="system-ui,-apple-system,sans-serif" font-size="14" font-weight="600" fill="${text}">${OWNER}/${REPO} — Star History</text>
  <text x="${width - padR}" y="30" text-anchor="end" font-family="system-ui,-apple-system,sans-serif" font-size="12" font-weight="600" fill="${accent}">${latest.stars} stars (${escapeXml(latest.date)})</text>
  ${gridLines}
  ${areaPath ? `<path d="${areaPath}" fill="${areaFill}"/>` : ''}
  ${coords.length > 1 ? `<path d="${linePath}" fill="none" stroke="${accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
  ${dots}
  ${xLabels}
</svg>
`;
}

async function main() {
    fs.mkdirSync(STATS_DIR, { recursive: true });

    const repoInfo = await fetchRepoInfo();
    const totalStars = Number(repoInfo.stargazers_count) || 0;
    const today = new Date().toISOString().slice(0, 10);

    const history = updateHistory(loadHistory(), today, totalStars);
    fs.writeFileSync(HISTORY_JSON, JSON.stringify(history, null, 2) + '\n', 'utf8');

    fs.writeFileSync(HISTORY_LIGHT_SVG, buildStarHistorySvg(history, 'light'), 'utf8');
    fs.writeFileSync(HISTORY_DARK_SVG, buildStarHistorySvg(history, 'dark'), 'utf8');

    let stargazers = [];
    let stargazersFetched = false;
    try {
        stargazers = await fetchAllStargazers();
        stargazersFetched = true;
    } catch (err) {
        console.warn(`Warning: ${err.message} (stargazers list requires GITHUB_TOKEN in GitHub Actions)`);
    }

    if (stargazersFetched || !fs.existsSync(STARGAZERS_SVG)) {
        const stargazersSvg = await buildStargazersSvg(stargazers, totalStars);
        fs.writeFileSync(STARGAZERS_SVG, stargazersSvg, 'utf8');
    }

    console.log(`Updated stats: ${totalStars} stars, ${stargazers.length} stargazers fetched, ${history.length} history snapshots.`);
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
