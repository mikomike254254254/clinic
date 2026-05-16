const {
  amountToSubunit,
  cleanText,
  currency,
  isEmail,
  json,
  methodNotAllowed,
  paystack,
  publicError,
  readJson
} = require('./_lib');

async function getOrCreateCustomer({ email, name, phone }) {
  try {
    const existing = await paystack(`/customer/${encodeURIComponent(email)}`);
    if (existing.data && existing.data.customer_code) return existing.data;
  } catch {
    // Paystack returns an error for unknown customers, then we create one below.
  }

  const [firstName, ...rest] = name.split(' ');
  const created = await paystack('/customer', {
    method: 'POST',
    body: {
      email,
      first_name: firstName || 'Client',
      last_name: rest.join(' ') || 'Consultation',
      phone
    }
  });
  return created.data;
}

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
    const customer = await getOrCreateCustomer({ email, name, phone });
    const dueDate = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const invoice = await paystack('/paymentrequest', {
      method: 'POST',
      body: {
        customer: customer.customer_code,
        amount,
        currency: currency(),
        due_date: dueDate,
        description: 'Private sexual health consultation fee',
        line_items: [
          {
            name: 'Private sexual health consultation',
            amount,
            quantity: 1
          }
        ],
        send_notification: true,
        has_invoice: true,
        draft: false,
        metadata: {
          kind: 'consultation_invoice',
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
      invoiceSent: true,
      requestCode: invoice.data && invoice.data.request_code,
      status: invoice.data && invoice.data.status,
      amount: fee,
      currency: currency()
    });
  } catch (error) {
    return json(res, error.statusCode || 500, publicError(error));
  }
};
