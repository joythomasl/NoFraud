const samples = {
  urgent: {
    sender: 'KYC Desk <notice@secure-bank-verify.example>',
    subject: 'FINAL NOTICE: account access ends today',
    body: 'Dear customer, your bank KYC has expired. Your account will be frozen in 30 minutes. Click https://secure-bank-verify.example/update now and enter your card details. Do not call the branch because this process is confidential.',
    links: 'https://secure-bank-verify.example/update', officialDomain: 'bank.example'
  },
  otp: {
    sender: 'Account Team <help@bank-check.example>',
    subject: 'Confirm your OTP to prevent account suspension',
    body: 'We detected a problem with your account. Reply with the OTP you just received or enter it at https://bank-check.example/confirm within 10 minutes to avoid suspension.',
    links: 'https://bank-check.example/confirm', officialDomain: 'bank.example'
  },
  ordinary: {
    sender: 'Bank notice <alerts@bank.example>',
    subject: 'Your monthly statement is ready',
    body: 'Your monthly statement is available. Open the bank app as you normally do to view it. This email does not ask you to reply or share any code.',
    links: '', officialDomain: 'bank.example'
  }
};

const form = document.getElementById('email-form');
const result = document.getElementById('result');
const error = document.getElementById('form-error');
const button = document.getElementById('check-button');

document.querySelectorAll('[data-sample]').forEach(sampleButton => {
  sampleButton.addEventListener('click', () => {
    const sample = samples[sampleButton.dataset.sample];
    for (const key of ['sender', 'subject', 'body', 'links']) document.getElementById(key).value = sample[key];
    document.getElementById('official-domain').value = sample.officialDomain;
    document.getElementById('details-email').open = true;
    document.getElementById('details-links').open = true;
    result.hidden = true;
    error.hidden = true;
    document.getElementById('body').focus();
  });
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  error.hidden = true;
  result.hidden = true;
  const links = document.getElementById('links').value.split(/\r?\n/).map(link => link.trim()).filter(Boolean);
  const payload = {
    sender: document.getElementById('sender').value.trim(),
    subject: document.getElementById('subject').value.trim(),
    body: document.getElementById('body').value.trim(),
    links, official_domain: document.getElementById('official-domain').value.trim()
  };
  if (!payload.sender && !payload.subject && !payload.body && !links.length) {
    showError('Paste an email or choose an example first.');
    return;
  }
  button.disabled = true;
  button.textContent = 'Checking email...';
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(response.status === 429
      ? 'Too many checks right now. Wait a minute and try again.'
      : (data.error || 'Could not check the email. Please try again.'));
    renderResult(data);
  } catch (cause) {
    showError(cause.message || 'Could not check the email. Please try again.');
  } finally {
    button.disabled = false;
    button.textContent = 'Check email';
  }
});

function renderResult(data) {
  const titles = {
    high: 'Strong warning signs', medium: 'Some warning signs',
    low: 'No obvious warning signs', unclear: 'We need more information'
  };
  result.dataset.verdict = data.verdict;
  document.getElementById('result-heading').textContent = titles[data.verdict] || titles.unclear;
  document.getElementById('result-summary').textContent = data.summary;
  document.getElementById('result-explanation').textContent = data.explanation || 'The available evidence does not confirm who sent this email.';
  document.getElementById('result-comparison').textContent = data.comparison || 'No comparison is available.';
  document.getElementById('result-sender').textContent = data.sender_check?.reason || 'The sender address could not be checked.';
  const list = document.getElementById('result-signals');
  list.replaceChildren();
  for (const signal of data.signals || []) {
    const item = document.createElement('li');
    item.textContent = signal;
    list.append(item);
  }
  document.getElementById('result-next').textContent = data.next_step;
  const linkSection = document.getElementById('result-links-section');
  const linkList = document.getElementById('result-links');
  linkList.replaceChildren();
  linkSection.hidden = !data.link_checks?.length;
  for (const link of data.link_checks || []) {
    const card = document.createElement('div');
    card.className = 'check-card';
    const heading = document.createElement('strong');
    heading.textContent = link.hostname || 'Unknown destination';
    const reason = document.createElement('p');
    reason.textContent = link.reason || 'Check this address independently.';
    card.append(heading, reason);
    linkList.append(card);
  }
  result.hidden = false;
  result.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function showError(message) {
  error.textContent = message;
  error.hidden = false;
  error.scrollIntoView({behavior: 'smooth', block: 'nearest'});
}
