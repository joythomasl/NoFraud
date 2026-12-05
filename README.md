# NoFraud — bank email scam checker

NoFraud helps a person pause before following a suspicious bank KYC email. The public web app and Chrome extension call the same Groq-powered API. The AI explains warning signs and gives one safe next step in plain English.

**Challenge stage:** The approach. **Scam type:** Fake bank/KYC email. **Intended users:** People who are unfamiliar with technology or feel pressured by an urgent message.

## What judges can try

1. Open the public Vercel URL without signing in.
2. Choose **Urgent KYC warning** or **OTP request**, then press **Check this email**. The examples include a bank website reference and suspicious links.
3. Choose **Ordinary alert** and compare the explanation.
4. Paste another email. Add a bank website obtained independently, and paste up to ten links, one per line. The app also extracts links from pasted text.
5. Review the detailed reason, sender comparison, destination of each link, and safe next step. The app inspects link addresses but does not open them or confirm a bank's real domain.

The app never calls an email "definitely safe." The result is guidance. People should open their bank app independently or call the number printed on their bank card.

## Architecture

`Web page or Chrome extension → Vercel Flask API → Groq chat completions → warning signs and next step`

Vercel deploys the root `app.py` as the backend function in the same project as the web page. There is no separate backend deployment for this setup.

The Groq API key stays on the server. After setup, the browser extension automatically reads the currently open Gmail message and sends its sender, subject, text, and link addresses to the NoFraud service and Groq for analysis. It does not scan the entire inbox. It shows an in-page warning for suspicious results. The popup still supports manual reading, pasted text, and a built-in example. No database stores submitted emails.

## Run locally

Use Python 3.10 or later.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
$env:GROQ_API_KEY = "your-key-from-Groq-Console"
.venv\Scripts\python app.py
```

Open `http://localhost:8080`. You can check `/health` to see whether the key was configured. Never commit an API key or put it in the extension.

Run the focused API tests with:

```powershell
.venv\Scripts\python -m unittest discover -s tests -v
```

## Deploy to Vercel

1. Import the [public NoFraud repository](https://github.com/joythomasl/NoFraud) at [vercel.com/new](https://vercel.com/new). Vercel recognizes the root `app.py` Flask application. Leave the root directory as `./` and the build/output settings at their defaults. The web assets are in `public/static` for Vercel's static file hosting.
2. In project settings, add an environment variable named `GROQ_API_KEY` and paste the key directly from [Groq Console](https://console.groq.com/keys). Select Production, Preview, and Development if needed. Keep the key out of GitHub and the extension.
3. Deploy or redeploy after adding the variable. Open the public `https://...vercel.app` URL and run both suspicious samples and the ordinary sample.
4. Use that URL for the deployed demo link, subject to the event's acceptance of Vercel links. The submission form currently labels its field **Cloud run URL**.

Vercel's [Flask guide](https://vercel.com/kb/guide/ship-a-flask-app-on-vercel) covers Git imports and zero-configuration deployment. Groq's [API reference](https://console.groq.com/docs/api-reference) documents the chat-completions endpoint.

## Load the Chrome extension for a live demo

1. In Chrome on a computer, open `chrome://extensions`, enable **Developer mode**, then select **Load unpacked** and choose this repository's `extension` folder. Reload any Gmail tab that was already open.
2. Open the extension and enter the deployed Vercel URL. Optionally enter a bank website from the bank's app or card. Leave **Automatically check each open Gmail message** selected and press **Save**.
3. Open a test message in Gmail. The extension analyzes the open message automatically and displays a warning inside Gmail if it finds suspicious text, sender, or links. For a manual check, use **Read open Gmail** and **Check email** in the popup. You can paste text or use **Use example** if Gmail's page layout prevents extraction.

The extension is a desktop demo. Chrome on mobile does not support this extension; the Vercel web page works on mobile.

## Scope and limits

- This version focuses on fake bank/KYC emails. It does not inspect calls, WhatsApp, SMS, attachments, or live websites.
- AI can make mistakes. A low-risk result is not proof that an email is genuine.
- With automatic scanning enabled, opening a Gmail message sends its content to the configured NoFraud service and Groq. Turn it off in extension settings if you prefer manual checks. Avoid real account numbers, passwords, or OTPs in demo messages.
- The bank website comparison uses the domain the person enters. It cannot independently establish which website is real. A matching domain or low-risk result does not prove safety.
- Link checks inspect addresses and visible link labels without visiting the destination. They do not inspect the destination page, redirects, attachments, or images.
- Gmail changes its page structure over time, so its extractor can require updates. The popup's paste option remains available.

## Security and operating the public demo

- The Groq key stays in Vercel's `GROQ_API_KEY` environment variable. The public API never returns it. NoFraud does not visit links, download attachments, or store submitted emails in a database.
- The API limits request and field sizes, checks link addresses without fetching them, and uses a fixed safe next step. AI verdicts remain advice, not proof of authenticity.
- The public `/api/analyze` endpoint can still be called by anyone. For meaningful rate limiting across Vercel functions, add a Vercel Firewall rule for `POST /api/analyze`: start with **20 requests per minute per IP**, then return **429** when exceeded. Adjust it if legitimate testing is blocked. See [Vercel's WAF rule guide](https://vercel.com/docs/vercel-firewall/vercel-waf/custom-rules). A process-local counter would not reliably limit a serverless deployment.
- Set conservative Groq project rate limits for the key used by this demo. If your Groq account supports it, also set a monthly spend limit. See [Groq project limits](https://console.groq.com/docs/projects) and [spend limits](https://console.groq.com/docs/spend-limits).
- Keep the deployed URL public for evaluation, and monitor Vercel function errors and Groq usage during the demo.
