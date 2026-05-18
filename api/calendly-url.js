const { json, publicError } = require('./_lib');
const DEFAULT_CALENDLY_URL = 'https://calendly.com/sexualhealthkenya-proton/30min';

async function calendly(path, token) {
  const response = await fetch(`https://api.calendly.com${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(payload.message || `Calendly request failed with status ${response.status}.`);
    err.statusCode = response.status;
    err.calendly = payload;
    throw err;
  }
  return payload;
}

module.exports = async function calendlyUrl(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return json(res, 405, { message: 'Method not allowed. Use GET.' });
  }

  try {
    const configuredUrl = process.env.CALENDLY_EVENT_URL || process.env.CALENDLY_SCHEDULING_URL;
    if (configuredUrl) {
      return json(res, 200, { url: configuredUrl, source: 'environment' });
    }

    const token = process.env.CALENDLY_ACCESS_TOKEN;
    if (!token) {
      return json(res, 200, {
        url: DEFAULT_CALENDLY_URL,
        source: 'default',
        message: 'Using the clinic default scheduling link.'
      });
    }

    const user = await calendly('/users/me', token);
    const userUri = user.resource && user.resource.uri;
    if (!userUri) throw new Error('Calendly user profile did not include a user URI.');

    const params = new URLSearchParams({ user: userUri, active: 'true', count: '1' });
    const eventTypes = await calendly(`/event_types?${params.toString()}`, token);
    const event = Array.isArray(eventTypes.collection) ? eventTypes.collection[0] : null;

    return json(res, 200, {
      url: event && event.scheduling_url ? event.scheduling_url : null,
      source: 'calendly-api',
      message: event ? undefined : 'No active Calendly event types were found.'
    });
  } catch (error) {
    if (DEFAULT_CALENDLY_URL) {
      return json(res, 200, {
        url: DEFAULT_CALENDLY_URL,
        source: 'default',
        message: 'Using the clinic default scheduling link while the Calendly API is unavailable.'
      });
    }
    return json(res, error.statusCode || 500, publicError(error));
  }
};
