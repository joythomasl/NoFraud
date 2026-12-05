// Scan only the currently open, visible Gmail message. Scanning is on by default.
let settings = {officialDomain: '', autoScan: true};
let lastFingerprint = '';
let scanNumber = 0;
let timer;
let retryTimer;
let failedFingerprint = '';
let retryAfter = 0;
const recentResults = new Map();
const host = document.createElement('div');
host.id = 'nofraud-message-check';
const shadow = host.attachShadow({mode: 'closed'});
const style = document.createElement('style');
style.textContent = `
  :host{all:initial}*{box-sizing:border-box}button{font:inherit;cursor:pointer}
  .notice{position:fixed;right:20px;bottom:20px;z-index:2147483647;width:min(390px,calc(100vw - 40px));max-height:70vh;overflow:auto;background:white;color:#173337;border:2px solid #b34837;border-radius:14px;box-shadow:0 14px 40px #0004;padding:18px;font:15px/1.45 system-ui,sans-serif}
  .notice.medium{border-color:#b27a1f}.notice.low{border-color:#28735f}.notice.unclear{border-color:#597282}
  .head{display:flex;align-items:start;justify-content:space-between;gap:12px}.head h2{margin:0;font-size:19px;line-height:1.25}.close{background:#eaf0ec;border:0;border-radius:7px;padding:5px 9px;font-size:13px}
  p{margin:9px 0}h3{font-size:14px;margin:15px 0 4px}ul{margin:6px 0;padding-left:21px}li{margin:5px 0}
  .link{border-top:1px solid #dce6df;padding-top:9px;overflow-wrap:anywhere}.foot{background:#edf5f0;border-radius:9px;padding:10px;margin-top:14px}
  .status{position:fixed;right:20px;bottom:20px;z-index:2147483647;background:#173f3b;color:white;border-radius:999px;padding:8px 14px;font:13px system-ui,sans-serif;box-shadow:0 4px 15px #0003}
  @media(max-width:500px){.notice,.status{right:10px;bottom:10px}}
`;
const container = document.createElement('div');
container.setAttribute('aria-live', 'polite');
shadow.append(style, container);
document.documentElement.append(host);

function visible(element) { return element && element.getClientRects().length > 0; }

function readOpenEmail() {
  const bodies = [...document.querySelectorAll('.a3s.aiL, .a3s')].filter(visible);
  const body = bodies.at(-1);
  const subject = document.querySelector('h2.hP');
  if (!body || !visible(subject)) return null;
  const senders = [...document.querySelectorAll('.gD[email]')].filter(visible);
  const links = [...body.querySelectorAll('a[href]')]
    .filter(anchor => /^https?:\/\//i.test(anchor.href))
    .slice(0, 10).map(anchor => ({url: anchor.href.slice(0, 2048), label: anchor.innerText.trim().slice(0, 300)}));
  return {
    sender: (senders.at(-1)?.getAttribute('email') || '').slice(0, 320),
    subject: subject.innerText.slice(0, 500), body: body.innerText.slice(0, 12000), links,
    official_domain: settings.officialDomain
  };
}

function addText(parent, tag, value, className) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = value;
  parent.append(element);
  return element;
}

function showStatus(message) { container.replaceChildren(); addText(container, 'div', message, 'status'); }
function clearNotice() { container.replaceChildren(); }

function displayResult(data) {
  const riskyLink = data.link_checks?.some(link => link.status === 'warning');
  const riskySender = data.sender_check?.status === 'warning';
  showResult(data, riskyLink || riskySender);
}

function showResult(data, addressWarning) {
  container.replaceChildren();
  const panel = document.createElement('section');
  const level = data.verdict === 'low' && addressWarning ? 'medium' : (data.verdict || 'unclear');
  panel.className = 'notice ' + level;
  panel.setAttribute('role', level === 'high' || level === 'medium' ? 'alertdialog' : 'dialog');
  panel.setAttribute('aria-label', 'NoFraud email result');
  const head = document.createElement('div'); head.className = 'head';
  const title = data.verdict === 'low' && addressWarning ? 'Address warning' :
    ({high: 'Strong warning signs', medium: 'Some warning signs', low: 'No obvious warning signs',
      unclear: 'Not enough information'}[data.verdict] || 'Email check result');
  addText(head, 'h2', title);
  const close = addText(head, 'button', 'Close', 'close');
  close.type = 'button'; close.setAttribute('aria-label', 'Dismiss result');
  close.addEventListener('click', clearNotice);
  panel.append(head);
  addText(panel, 'p', data.verdict === 'low' && addressWarning
    ? 'A sender or link address differs from the bank website you entered. Check it before acting.'
    : data.verdict === 'low' ? 'No obvious warning signs were found. This does not verify the email.'
    : (data.summary || 'Pause before acting on this email.'));
  addText(panel, 'h3', 'Why we reached this result');
  addText(panel, 'p', data.explanation || 'Check the sender and links independently.');
  const signals = document.createElement('ul');
  for (const signal of data.signals || []) addText(signals, 'li', signal);
  panel.append(signals);
  addText(panel, 'h3', 'Address check');
  addText(panel, 'p', data.comparison || 'Check the sender and links against a bank website you obtained independently.');
  addText(panel, 'h3', 'Sender comparison');
  addText(panel, 'p', data.sender_check?.reason || 'No sender comparison available.');
  for (const link of data.link_checks || []) {
    const block = document.createElement('div'); block.className = 'link';
    addText(block, 'strong', 'Link opens ' + (link.hostname || 'an unknown website'));
    addText(block, 'p', link.reason || 'Check this link independently.');
    panel.append(block);
  }
  const foot = document.createElement('div'); foot.className = 'foot';
  addText(foot, 'strong', 'What to do now');
  addText(foot, 'p', data.next_step || 'Open your bank app independently.');
  panel.append(foot); container.append(panel);
}

function showFailure(message, retryable) {
  container.replaceChildren();
  const panel = document.createElement('section');
  panel.className = 'notice unclear';
  panel.setAttribute('role', 'alertdialog');
  panel.setAttribute('aria-label', 'NoFraud could not check this email');
  const head = document.createElement('div'); head.className = 'head';
  addText(head, 'h2', 'Could not check this email');
  const close = addText(head, 'button', 'Close', 'close');
  close.type = 'button'; close.addEventListener('click', clearNotice);
  panel.append(head);
  addText(panel, 'p', message);
  addText(panel, 'p', retryable ? 'NoFraud will try again automatically. Until then, do not act on uncertain links.'
    : 'Do not act on uncertain links. Open your bank app yourself if you need to check.');
  container.append(panel);
}

async function checkOpenEmail() {
  if (!settings.autoScan) { ++scanNumber; lastFingerprint = ''; failedFingerprint = ''; clearTimeout(retryTimer); clearNotice(); return; }
  const email = readOpenEmail();
  if (!email) { ++scanNumber; lastFingerprint = ''; clearNotice(); return; }
  const fingerprint = JSON.stringify(email);
  if (fingerprint === lastFingerprint) return;
  if (fingerprint === failedFingerprint && Date.now() < retryAfter) return;
  lastFingerprint = fingerprint;
  const currentScan = ++scanNumber;
  if (recentResults.has(fingerprint)) { displayResult(recentResults.get(fingerprint)); return; }
  showStatus('NoFraud is checking this email…');
  try {
    const response = await chrome.runtime.sendMessage({type: 'ANALYZE_EMAIL', email});
    if (currentScan !== scanNumber) return;
    if (!response?.ok) throw Object.assign(new Error(response?.error || 'Could not check this email.'),
      {retryable: response?.retryable !== false});
    const data = response.data;
    failedFingerprint = '';
    clearTimeout(retryTimer);
    recentResults.set(fingerprint, data);
    if (recentResults.size > 12) recentResults.delete(recentResults.keys().next().value);
    displayResult(data);
  } catch (error) {
    if (currentScan !== scanNumber) return;
    showFailure(error.message || 'NoFraud could not check this email.', error.retryable !== false);
    if (error.retryable !== false) {
      lastFingerprint = '';
      failedFingerprint = fingerprint;
      retryAfter = Date.now() + 30000;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => { failedFingerprint = ''; scheduleScan(); }, 30000);
    }
  }
}

function scheduleScan() { clearTimeout(timer); timer = setTimeout(checkOpenEmail, 650); }
chrome.storage.local.get(['officialDomain', 'autoScan']).then(stored => {
  settings = {officialDomain: stored.officialDomain || '', autoScan: stored.autoScan !== false};
  scheduleScan();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.officialDomain) settings.officialDomain = changes.officialDomain.newValue || '';
  if (changes.autoScan) settings.autoScan = changes.autoScan.newValue !== false;
  recentResults.clear();
  lastFingerprint = '';
  failedFingerprint = '';
  clearTimeout(retryTimer);
  scheduleScan();
});
new MutationObserver(scheduleScan).observe(document.documentElement, {childList: true, subtree: true, characterData: true});
