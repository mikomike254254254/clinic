const {
  amountToSubunit,
  cleanText,
  currency,
  getOrigin,
  isEmail,
  json,
  methodNotAllowed,
  paystack,
  publicError,
  readJson
} = require('./_lib');

module.exports = async function createConsultationInvoice(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res);

  try {
    const body = await readJson(req);
    const name = cleanText(body.name, 120);
    const email = cleanText(body.email, 160).toLowerCase();
    const phone = cleanText(body.phone, 40);
    const preferredDate = cleanText(body.preferredDate, 80);
    const preferredTime = cleanText(body.preferredTime, 80);
    const consultationType = cleanText(body.consultationType, 100);
    const topic = cleanText(body.topic, 120);
    const message = cleanText(body.message, 500);

    if (!name) return json(res, 400, { message: 'Full name is required.' });
    if (!isEmail(email)) return json(res, 400, { message: 'A valid email is required.' });
    if (!phone) return json(res, 400, { message: 'Phone number is required.' });

    const fee = Number(process.env.CONSULTATION_FEE_KES || 799);
    const amount = amountToSubunit(fee);
    const reference = `SHK-CONSULT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const origin = getOrigin(req);

    const checkout = await paystack('/transaction/initialize', {
      method: 'POST',
      body: {
        email,
        amount,
        currency: currency(),
        reference,
        callback_url: `${origin}/?payment=consultation&reference=${encodeURIComponent(reference)}`,
        metadata: {
          kind: 'consultation_booking',
          customer_name: name,
          customer_phone: phone,
          support_email: process.env.SUPPORT_EMAIL || 'sexualhealthkenya@proton.me',
          preferred_date: preferredDate,
          preferred_time: preferredTime,
          consultation_type: consultationType,
          topic,
          message
        }
      }
    });

    return json(res, 200, {
      authorizationUrl: checkout.data && checkout.data.authorization_url,
      accessCode: checkout.data && checkout.data.access_code,
      reference,
      amount: fee,
      currency: currency()
    });
  } catch (error) {
    return json(res, error.statusCode || 500, publicError(error));
  }
};
