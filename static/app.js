const samples = {
  urgent: {
    sender: 'KYC Desk <notice@secure-bank-verify.example>',
    subject: 'FINAL NOTICE: account access ends today',
    body: 'Dear customer, your bank KYC has expired. Your account will be frozen in 30 minutes. Click https://secure-bank-verify.example/update now and enter your card details. Do not call the branch because this process is confidential.',
    link: 'https://secure-bank-verify.example/update'
  },
  otp: {
    sender: 'Account Team <help@bank-check.example>',
    subject: 'Confirm your OTP to prevent account suspension',
    body: 'We detected a problem with your account. Reply with the OTP you just received or enter it at https://bank-check.example/confirm within 10 minutes to avoid suspension.',
    link: 'https://bank-check.example/confirm'
  },
  ordinary: {
    sender: 'Bank notice <alerts@bank.example>',
    subject: 'Your monthly statement is ready',
    body: 'Your monthly statement is available. Open the bank app as you normally do to view it. This email does not ask you to reply or share any code.',
    link: ''
  }
};

const form = document.getElementById('email-form');
const result = document.getElementById('result');
const error = document.getElementById('form-error');
const button = document.getElementById('check-button');

document.querySelectorAll('[data-sample]').forEach(sampleButton => {
  sampleButton.addEventListener('click', () => {
    const sample = samples[sampleButton.dataset.sample];
    for (const key of ['sender', 'subject', 'body', 'link']) document.getElementById(key).value = sample[key];
    result.hidden = true;
    error.hidden = true;
    document.getElementById('body').focus();
  });
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  error.hidden = true;
  result.hidden = true;
  const link = document.getElementById('link').value.trim();
  const payload = {
    sender: document.getElementById('sender').value.trim(),
    subject: document.getElementById('subject').value.trim(),
    body: document.getElementById('body').value.trim(),
    links: link ? [link] : []
  };
  if (!payload.sender && !payload.subject && !payload.body && !link) {
    showError('Paste an email or choose an example first.');
    return;
  }
  button.disabled = true;
  button.textContent = 'Checking email…';
  try {
    const response = await fetch('/api/analyze', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Could not check the email.');
    renderResult(data);
  } catch (cause) {
    showError(cause.message || 'Could not check the email. Please try again.');
  } finally {
    button.disabled = false;
    button.textContent = '✦ Check this email';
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
  const list = document.getElementById('result-signals');
  list.replaceChildren();
  for (const signal of data.signals || []) {
    const item = document.createElement('li');
    item.textContent = signal;
    list.append(item);
  }
  document.getElementById('result-next').textContent = data.next_step;
  result.hidden = false;
  result.scrollIntoView({behavior: 'smooth', block: 'start'});
}

function showError(message) {
  error.textContent = message;
  error.hidden = false;
  error.scrollIntoView({behavior: 'smooth', block: 'nearest'});
}
