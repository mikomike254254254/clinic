const { getOrigin, json, paystack, publicError, readJson } = require('./_lib');

module.exports = async function verifyPayment(req, res) {
  try {
    let reference = '';
    if (req.method === 'GET') {
      const url = new URL(req.url, getOrigin(req));
      reference = url.searchParams.get('reference') || url.searchParams.get('trxref') || '';
    } else if (req.method === 'POST') {
      const body = await readJson(req);
      reference = body.reference || body.trxref || '';
    } else {
      res.setHeader('Allow', 'GET, POST');
      return json(res, 405, { message: 'Method not allowed. Use GET or POST.' });
    }

    reference = String(reference).trim();
    if (!reference) return json(res, 400, { message: 'Payment reference is required.' });

    const result = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
    const data = result.data || {};

    return json(res, 200, {
      paid: data.status === 'success',
      status: data.status,
      reference: data.reference,
      amount: data.amount,
      currency: data.currency,
      paidAt: data.paid_at,
      customerEmail: data.customer && data.customer.email,
      metadata: data.metadata || {}
    });
  } catch (error) {
    return json(res, error.statusCode || 500, publicError(error));
  }
};
