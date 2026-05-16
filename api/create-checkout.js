const {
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
} = require('./_lib');

module.exports = async function createCheckout(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res);

  try {
    const body = await readJson(req);
    const customer = body.customer || {};
    const email = cleanText(customer.email, 160).toLowerCase();
    const deliveryAddress = cleanText(body.deliveryAddress, 260);

    if (!isEmail(email)) return json(res, 400, { message: 'A valid customer email is required.' });
    if (!deliveryAddress) return json(res, 400, { message: 'Delivery address is required.' });

    const totals = normalizeCart(body.cart);
    const reference = `SHK-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const origin = getOrigin(req);

    const payload = {
      email,
      amount: amountToSubunit(totals.total),
      currency: currency(),
      reference,
      callback_url: `${origin}/?payment=product&reference=${encodeURIComponent(reference)}`,
      metadata: {
        kind: 'product_order',
        support_email: process.env.SUPPORT_EMAIL || 'sexualhealthkenya@proton.me',
        delivery_address: deliveryAddress,
        subtotal: totals.subtotal,
        delivery: totals.delivery,
        total: totals.total,
        items: totals.items.map(item => ({
          id: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          qty: item.qty
        }))
      }
    };

    const result = await paystack('/transaction/initialize', {
      method: 'POST',
      body: payload
    });

    return json(res, 200, {
      authorizationUrl: result.data.authorization_url,
      accessCode: result.data.access_code,
      reference,
      amount: totals.total,
      currency: payload.currency
    });
  } catch (error) {
    return json(res, error.statusCode || 500, publicError(error));
  }
};
