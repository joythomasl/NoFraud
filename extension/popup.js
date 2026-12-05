const toggle = document.getElementById('auto-scan');
const toggleText = toggle.nextElementSibling;
const domain = document.getElementById('official-domain');
const status = document.getElementById('status');

function updateToggleText() {
  toggleText.textContent = toggle.checked ? 'Automatic checking is on' : 'Automatic checking is paused';
}

chrome.storage.local.get(['autoScan', 'officialDomain']).then(stored => {
  toggle.checked = stored.autoScan !== false;
  domain.value = stored.officialDomain || '';
  updateToggleText();
}).catch(() => { status.textContent = 'Could not load settings. Reload the extension.'; });

toggle.addEventListener('change', async () => {
  try {
    await chrome.storage.local.set({autoScan: toggle.checked});
    updateToggleText();
    status.textContent = toggle.checked ? 'Checking open Gmail messages.' : 'Checking paused.';
  } catch {
    toggle.checked = !toggle.checked;
    updateToggleText();
    status.textContent = 'Could not save the setting. Try again.';
  }
});

document.getElementById('save-domain').addEventListener('click', async () => {
  try {
    const officialDomain = validateDomain(domain.value);
    await chrome.storage.local.set({officialDomain});
    domain.value = officialDomain;
    status.textContent = officialDomain ? 'Bank website saved for comparison.' : 'Bank website cleared.';
  } catch (error) { status.textContent = error.message; }
});

function validateDomain(value) {
  const input = value.trim().toLowerCase();
  if (!input) return '';
  let url;
  try { url = new URL(input.includes('://') ? input : 'https://' + input); }
  catch { throw new Error('Enter a website such as bank.example.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.') ||
      !/^[a-z0-9.-]+$/.test(url.hostname) || url.username || url.password || url.port || url.search || url.hash) {
    throw new Error('Enter a website such as bank.example.');
  }
  return url.hostname;
}
