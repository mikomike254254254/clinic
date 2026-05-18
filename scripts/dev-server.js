const fs = require('node:fs');
const fsp = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { URL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const API_DIR = path.join(ROOT, 'api');
const PORT = Number(process.env.PORT || 3000);
const ENV_FILES = ['.env.local', '.env'];

function loadLocalEnv() {
  for (const fileName of ENV_FILES) {
    const filePath = path.join(ROOT, fileName);
    if (!fs.existsSync(filePath)) continue;

    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const separator = line.indexOf('=');
      if (separator <= 0) continue;

      const key = line.slice(0, separator).trim();
      if (!key || process.env[key]) continue;

      let value = line.slice(separator + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  }
}

loadLocalEnv();

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp'
};

function sendJson(res, statusCode, body) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function resolveInsideRoot(relativePath) {
  const resolved = path.resolve(ROOT, `.${relativePath}`);
  return resolved.startsWith(ROOT) ? resolved : null;
}

async function serveFile(filePath, res) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const stream = fs.createReadStream(filePath);

  res.statusCode = 200;
  res.setHeader('Content-Type', contentType);

  await new Promise((resolve, reject) => {
    stream.on('error', reject);
    res.on('close', resolve);
    stream.on('end', resolve);
    stream.pipe(res);
  });
}

async function handleApi(req, res, pathname) {
  const routeName = pathname.replace(/^\/api\//, '');
  const modulePath = path.join(API_DIR, `${routeName}.js`);

  if (!modulePath.startsWith(API_DIR) || !fs.existsSync(modulePath)) {
    return sendJson(res, 404, { message: 'API route not found.' });
  }

  delete require.cache[require.resolve(modulePath)];

  try {
    const handler = require(modulePath);
    await handler(req, res);
  } catch (error) {
    console.error(`Local API error on ${pathname}:`, error);
    if (!res.writableEnded) {
      sendJson(res, error.statusCode || 500, {
        message: error.message || 'Local API request failed.'
      });
    }
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host || `localhost:${PORT}`}`);
    const pathname = decodeURIComponent(requestUrl.pathname);

    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, pathname);
      return;
    }

    let filePath = pathname === '/' ? resolveInsideRoot('/index.html') : resolveInsideRoot(pathname);
    if (!filePath) {
      sendJson(res, 403, { message: 'Forbidden path.' });
      return;
    }

    try {
      const stats = await fsp.stat(filePath);
      if (stats.isDirectory()) filePath = path.join(filePath, 'index.html');
      await serveFile(filePath, res);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    if (!path.extname(pathname)) {
      await serveFile(path.join(ROOT, 'index.html'), res);
      return;
    }

    sendJson(res, 404, { message: 'File not found.' });
  } catch (error) {
    console.error('Local dev server error:', error);
    if (!res.writableEnded) {
      sendJson(res, 500, { message: 'Local dev server failed.' });
    }
  }
});

server.listen(PORT, () => {
  console.log(`Local SHK dev server running at http://localhost:${PORT}`);
});
