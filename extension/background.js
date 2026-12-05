// The service worker keeps the server request separate from Gmail's page scripts.
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'ANALYZE_EMAIL' || !sender.tab?.url?.startsWith('https://mail.google.com/')) return;
  (async () => {
    const {serviceUrl} = await chrome.storage.local.get('serviceUrl');
    if (!serviceUrl) throw new Error('Set your NoFraud website URL in the extension first.');
    const url = new URL(serviceUrl);
    const allowed = (url.protocol === 'https:' && url.hostname.endsWith('.vercel.app')) ||
      (url.protocol === 'http:' && url.hostname === 'localhost' && url.port === '8080');
    if (!allowed || url.pathname !== '/' || url.search || url.hash) throw new Error('The saved website URL is invalid.');
    const response = await fetch(url.origin + '/api/analyze', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(message.email)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not check this email.');
    return data;
  })().then(data => sendResponse({ok: true, data}), error => sendResponse({ok: false, error: error.message || 'Could not reach NoFraud.'}));
  return true;
});
