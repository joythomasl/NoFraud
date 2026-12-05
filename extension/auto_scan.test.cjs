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
    children: [], append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; }, setAttribute() {}, addEventListener() {},
    attachShadow() { this.shadow = element(); return this.shadow; }, getClientRects() { return [1]; },
    querySelectorAll() { return []; }
  });
  const body = {...element(), innerText: 'A first email with a request to check your account.'};
  const sender = {...element(), getAttribute() { return 'notice@example.test'; }};
  const subject = {...element(), innerText: 'First email'};
  const pageRoot = element();
  const document = {
    documentElement: pageRoot, createElement: element,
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
        const verdict = message.email.subject === 'Second email' ? 'high' :
          message.email.subject === 'Third email' ? 'unclear' : 'low';
        return {ok: true, data: {verdict,
          link_checks: [], sender_check: {status: 'unknown'}}};
      }}
    }
  };
  vm.runInNewContext(source('content.js'), context);
  const resultPanel = () => pageRoot.children[0].shadow.children[1].children[0];
  await pause(800);
  assert.equal(sent.length, 1, 'the first open email should scan without a popup click');
  assert.equal(sent[0].email.subject, 'First email');
  assert.equal(resultPanel().className, 'notice low', 'low-risk mail should show a popup');
  assert.equal(resultPanel().children[0].children[0].textContent, 'No obvious warning signs');

  subject.innerText = 'Second email';
  body.innerText = 'A different message is open now.';
  observerCallback();
  await pause(800);
  assert.equal(sent.length, 2, 'opening another email should scan it');
  assert.equal(resultPanel().className, 'notice high', 'suspicious mail should show a warning popup');

  subject.innerText = 'Third email';
  failNext = true;
  observerCallback();
  await pause(800);
  assert.equal(resultPanel().children[0].children[0].textContent, 'Could not check this email');
  await pause(800);
  assert.equal(sent.length, 4, 'a temporary failure should retry automatically');
  assert.equal(resultPanel().className, 'notice unclear', 'unclear mail should also show a popup');

  storageCallback({autoScan: {newValue: false}}, 'local');
  subject.innerText = 'Fourth email';
  observerCallback();
  await pause(800);
  assert.equal(sent.length, 4, 'pausing should stop automatic requests');
});
