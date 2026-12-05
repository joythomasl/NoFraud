const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

test('background sends Gmail messages only to the fixed NoFraud API', async () => {
  let listener;
  let requestedUrl;
  const context = {
    chrome: {runtime: {onMessage: {addListener(callback) { listener = callback; }}}},
    AbortSignal,
    fetch: async url => {
      requestedUrl = url;
      return {ok: true, json: async () => ({verdict: 'low'})};
    }
  };
  vm.runInNewContext(source('background.js'), context);
  const reply = new Promise(resolve => {
    const handled = listener({type: 'ANALYZE_EMAIL', email: {body: 'Test message'}},
      {url: 'https://mail.google.com/mail/u/0/#inbox'}, resolve);
    assert.equal(handled, true);
  });
  assert.equal((await reply).ok, true);
  assert.equal(requestedUrl, 'https://nofraud.vercel.app/api/analyze');
});

test('open Gmail messages scan automatically and pause stops requests', async () => {
  let observerCallback;
  let storageCallback;
  let failNext = false;
  const sent = [];
  const element = () => ({
    append() {}, replaceChildren() {}, setAttribute() {},
    attachShadow() { return element(); }, getClientRects() { return [1]; },
    querySelectorAll() { return []; }
  });
  const body = {...element(), innerText: 'A first email with a request to check your account.'};
  const sender = {...element(), getAttribute() { return 'notice@example.test'; }};
  const subject = {...element(), innerText: 'First email'};
  const document = {
    documentElement: element(), createElement: element,
    querySelectorAll(selector) {
      if (selector === '.a3s.aiL, .a3s') return [body];
      if (selector === '.gD[email]') return [sender];
      return [];
    },
    querySelector(selector) { return selector === 'h2.hP' ? subject : null; }
  };
  const context = {
    document, setTimeout: (callback, delay) => setTimeout(callback, delay === 30000 ? 100 : delay), clearTimeout,
    MutationObserver: class {
      constructor(callback) { observerCallback = callback; }
      observe() {}
    },
    chrome: {
      storage: {
        local: {get: async () => ({})},
        onChanged: {addListener(callback) { storageCallback = callback; }}
      },
      runtime: {sendMessage: async message => {
        sent.push(message);
        if (failNext) { failNext = false; return {ok: false, error: 'Temporary failure', retryable: true}; }
        return {ok: true, data: {verdict: 'low', link_checks: [], sender_check: {status: 'unknown'}}};
      }}
    }
  };
  vm.runInNewContext(source('content.js'), context);
  await pause(800);
  assert.equal(sent.length, 1, 'the first open email should scan without a popup click');
  assert.equal(sent[0].email.subject, 'First email');

  subject.innerText = 'Second email';
  body.innerText = 'A different message is open now.';
  observerCallback();
  await pause(800);
  assert.equal(sent.length, 2, 'opening another email should scan it');

  subject.innerText = 'Third email';
  failNext = true;
  observerCallback();
  await pause(1500);
  assert.equal(sent.length, 4, 'a temporary failure should retry automatically');

  storageCallback({autoScan: {newValue: false}}, 'local');
  subject.innerText = 'Fourth email';
  observerCallback();
  await pause(800);
  assert.equal(sent.length, 4, 'pausing should stop automatic requests');
});
