// Only the deployed NoFraud API can receive the open message.
const API_URL = 'https://nofraud.vercel.app/api/analyze';
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'ANALYZE_EMAIL' || !sender.url?.startsWith('https://mail.google.com/')) return;
  (async () => {
    if (!message.email || typeof message.email !== 'object' || JSON.stringify(message.email).length > 40000) {
      throw Object.assign(new Error('The email is too large to check.'), {retryable: false});
    }
    const response = await fetch(API_URL, {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(message.email),
      signal: AbortSignal.timeout(20000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(response.status === 429
      ? 'Too many checks right now. Wait a minute and try again.'
      : (data.error || 'Could not check this email.')), {retryable: response.status === 429 || response.status >= 500});
    if (!['high', 'medium', 'low', 'unclear'].includes(data.verdict)) throw new Error('NoFraud returned an incomplete result.');
    return data;
  })().then(data => sendResponse({ok: true, data}), error => sendResponse({ok: false, error: error.message || 'Could not reach NoFraud.', retryable: error.retryable !== false}));
  return true;
});
