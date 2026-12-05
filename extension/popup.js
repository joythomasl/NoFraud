const fields = Object.fromEntries(['service', 'sender', 'subject', 'body'].map(id => [id, document.getElementById(id)]));
const status = document.getElementById('status');
const result = document.getElementById('result');
let extractedLinks = [];

chrome.storage.local.get(['serviceUrl'], stored => {
  if (stored.serviceUrl) fields.service.value = stored.serviceUrl;
});

document.getElementById('save').addEventListener('click', async () => {
  try {
    const base = validateServiceUrl(fields.service.value);
    await chrome.storage.local.set({serviceUrl: base});
    fields.service.value = base;
    status.textContent = 'Cloud Run URL saved.';
  } catch (error) { status.textContent = error.message; }
});

document.getElementById('sample').addEventListener('click', () => {
  fields.sender.value = 'KYC Desk <notice@secure-bank-verify.example>';
  fields.subject.value = 'FINAL NOTICE: your bank account closes today';
  fields.body.value = 'Your KYC has expired. Your account will be frozen in 30 minutes. Click https://secure-bank-verify.example/update and enter your card details. Keep this confidential.';
  extractedLinks = ['https://secure-bank-verify.example/update'];
  updateLinkCount();
  result.hidden = true;
  status.textContent = 'Example loaded. Press Check email.';
});

document.getElementById('read').addEventListener('click', async () => {
  status.textContent = '';
  result.hidden = true;
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    if (!tab?.id || !tab.url?.startsWith('https://mail.google.com/')) {
      throw new Error('Open an email in Gmail first, or use the example.');
    }
    const [execution] = await chrome.scripting.executeScript({
      target: {tabId: tab.id},
      func: () => {
        const visible = element => element && element.getClientRects().length > 0;
        const bodies = [...document.querySelectorAll('.a3s.aiL, .a3s')].filter(visible);
        const body = bodies.at(-1);
        const senders = [...document.querySelectorAll('.gD[email]')].filter(visible);
        return {
          sender: senders.at(-1)?.getAttribute('email') || '',
          subject: document.querySelector('h2.hP')?.innerText || '',
          body: body?.innerText || '',
          links: body ? [...body.querySelectorAll('a[href]')].map(a => a.href).filter(url => /^https?:\/\//i.test(url)).slice(0, 10) : []
        };
      }
    });
    const email = execution?.result;
    if (!email?.body && !email?.subject) throw new Error('Could not find an open Gmail message. Paste its text into the box.');
    fields.sender.value = email.sender;
    fields.subject.value = email.subject;
    fields.body.value = email.body.slice(0, 12000);
    extractedLinks = email.links;
    updateLinkCount();
    status.textContent = 'Email loaded. Review it, then press Check email.';
  } catch (error) { status.textContent = error.message || 'Could not read Gmail.'; }
});

document.getElementById('check').addEventListener('click', async () => {
  status.textContent = '';
  result.hidden = true;
  let base;
  try { base = validateServiceUrl(fields.service.value); }
  catch (error) { status.textContent = error.message; return; }
  if (!fields.body.value.trim() && !fields.subject.value.trim() && !fields.sender.value.trim()) {
    status.textContent = 'Open an email, paste its text, or choose the example.';
    return;
  }
  const button = document.getElementById('check');
  button.disabled = true;
  button.textContent = 'Checking…';
  try {
    const response = await fetch(base + '/api/analyze', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({sender: fields.sender.value, subject: fields.subject.value, body: fields.body.value, links: extractedLinks})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not check the email.');
    renderResult(data);
  } catch (error) { status.textContent = error.message || 'Could not reach the service.'; }
  finally { button.disabled = false; button.textContent = 'Check email'; }
});

function validateServiceUrl(value) {
  let url;
  try { url = new URL(value.trim()); } catch { throw new Error('Enter your Cloud Run URL first.'); }
  const allowed = (url.protocol === 'https:' && url.hostname.endsWith('.run.app')) ||
    (url.protocol === 'http:' && url.hostname === 'localhost' && url.port === '8080');
  if (!allowed || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Use a Cloud Run https://…run.app URL.');
  }
  return url.origin;
}

function updateLinkCount() {
  const label = document.getElementById('link-count');
  label.textContent = `${extractedLinks.length} link${extractedLinks.length === 1 ? '' : 's'} found in this email.`;
  label.hidden = extractedLinks.length === 0;
}

function renderResult(data) {
  const titles = {high: 'Strong warning signs', medium: 'Some warning signs', low: 'No obvious warning signs', unclear: 'Unclear — pause and verify'};
  result.dataset.verdict = data.verdict;
  document.getElementById('result-title').textContent = titles[data.verdict] || titles.unclear;
  document.getElementById('result-summary').textContent = data.summary || '';
  const list = document.getElementById('result-signals');
  list.replaceChildren();
  for (const signal of data.signals || []) { const li = document.createElement('li'); li.textContent = signal; list.append(li); }
  document.getElementById('result-next').textContent = data.next_step || 'Open your bank app independently.';
  result.hidden = false;
  status.textContent = '';
}
