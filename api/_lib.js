const PAYSTACK_BASE_URL = 'https://api.paystack.co';

function json(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function methodNotAllowed(res, allowed = 'POST') {
  res.setHeader('Allow', allowed);
  return json(res, 405, { message: `Method not allowed. Use ${allowed}.` });
}

function getOrigin(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return host ? `${proto}://${host}` : 'http://localhost:3000';
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error('Request body is too large.'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON request body.'));
      }
    });
    req.on('error', reject);
  });
}

function isEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function cleanText(value, max = 180) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function paystackSecret() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) {
    const err = new Error('Paystack is not configured. Set PAYSTACK_SECRET_KEY in Vercel environment variables.');
    err.statusCode = 500;
    throw err;
  }
  return key;
}

function currency() {
  return process.env.PAYSTACK_CURRENCY || 'KES';
}

function amountToSubunit(amount) {
  const multiplier = Number(process.env.PAYSTACK_AMOUNT_MULTIPLIER || 100);
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Amount must be a positive number.');
  }
  return Math.round(value * multiplier);
}

async function paystack(path, options = {}) {
  const response = await fetch(`${PAYSTACK_BASE_URL}${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${paystackSecret()}`,
      'Content-Type': 'application/json'
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.status === false) {
    const err = new Error(payload.message || `Paystack request failed with status ${response.status}.`);
    err.statusCode = response.status;
    err.paystack = payload;
    throw err;
  }
  return payload;
}

function normalizeCart(cart) {
  if (!Array.isArray(cart) || cart.length === 0) {
    throw new Error('Cart is empty.');
  }

  const items = cart.slice(0, 50).map(item => {
    const qty = Math.max(1, Math.min(50, Number.parseInt(item.qty, 10) || 1));
    const price = Number(item.price);
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Cart contains an invalid price.');
    }
    return {
      id: cleanText(item.id, 40),
      name: cleanText(item.name, 120) || 'Store item',
      category: cleanText(item.cat || item.category, 80),
      price,
      qty,
      lineTotal: price * qty
    };
  });

  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const delivery = subtotal >= 2000 ? 0 : 200;
  const total = subtotal + delivery;

  return { items, subtotal, delivery, total };
}

function publicError(error) {
  return {
    message: error.message || 'Request failed.',
    details: process.env.NODE_ENV === 'development' ? error.paystack : undefined
  };
}

module.exports = {
  amountToSubunit,
  cleanText,
  currency,
  getOrigin,
  isEmail,
  json,
  methodNotAllowed,
  normalizeCart,
  paystack,
  publicError,
  readJson
};
