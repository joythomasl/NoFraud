# NoFraud — bank email scam checker

NoFraud helps a person pause before following a suspicious bank KYC email. The public web app and the Chrome extension call the same Gemini-powered API. The AI explains warning signs and gives one safe next step in plain English.

**Challenge stage:** The approach. **Scam type:** Fake bank/KYC email. **Intended users:** People who are unfamiliar with technology or feel pressured by an urgent message.

## What judges can try

1. Open the public Cloud Run URL without signing in.
2. Choose **Urgent KYC warning** or **OTP request**, then press **Check this email**.
3. Choose **Ordinary alert** and compare the explanation.
4. Paste another email. The app reads its text and link hostnames; it does not visit those links.

The app never calls an email "definitely safe." The result is guidance. People should open their bank app independently or call the number printed on their bank card.

## Architecture

`Browser web page or Chrome extension → Cloud Run /api/analyze → Gemini API → simple warning and next step`

The Gemini API key stays on the server. The browser extension reads only the currently open Gmail tab when the user presses **Read open Gmail**. It has no inbox-wide access. It can also accept pasted text or use a built-in example. No database stores submitted emails.

## Run locally

Use Python 3.10 or later.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
$env:GEMINI_API_KEY = "your-key-from-Google-AI-Studio"
.venv\Scripts\python app.py
```

Open `http://localhost:8080`. You can check `/health` to see whether the key was configured. Never commit an API key or put it in the extension.

Run the focused API tests with:

```powershell
.venv\Scripts\python -m unittest discover -s tests -v
```

## Deploy to Cloud Run

1. Create a Google Cloud project and enable billing. Open Cloud Shell in that project.
2. Clone this public GitHub repository in Cloud Shell and enter its folder.
3. Run:

   ```bash
   gcloud run deploy nofraud --source . --region asia-south1 --allow-unauthenticated
   ```

   Cloud Run builds the included Dockerfile and returns a public `https://...run.app` URL. Enable any required APIs if prompted.
4. In Google Cloud Console, open **Cloud Run → nofraud → Edit & deploy new revision → Variables & Secrets**. Add `GEMINI_API_KEY` as an environment variable and deploy the revision. For a longer-lived service, use Secret Manager.
5. Open the Cloud Run URL in a private browser window and run both sample checks. Submit this URL in the Hack2Skill **Deployed Link (Cloud run URL)** field.

Google's [Cloud Run source deployment guide](https://docs.cloud.google.com/run/docs/deploying-source-code) describes the `--source .` flow. Google's [Gemini API guide](https://ai.google.dev/gemini-api/docs/get-started) shows how to create the API key.

## Load the Chrome extension for a live demo

1. In Chrome on a computer, open `chrome://extensions`, enable **Developer mode**, then select **Load unpacked** and choose this repository's `extension` folder.
2. Open the extension and enter the deployed Cloud Run URL; press **Save**.
3. In Gmail, open a test message, click the extension, press **Read open Gmail**, then **Check email**. If Gmail's page layout prevents extraction, paste the message into the popup or press **Use example**.

The extension is a desktop demo. Chrome on mobile does not support this extension; the Cloud Run web page works on mobile.

## Scope and limits

- This version focuses on fake bank/KYC emails. It does not inspect calls, WhatsApp, SMS, attachments, or live websites.
- Gemini can make mistakes. A low-risk result is not proof that an email is genuine.
- The service submits the text the user chooses to analyze to Gemini. Avoid submitting real account numbers, passwords, or OTPs.
- Gmail changes its page structure over time, so its extractor can require updates. The popup's paste option remains available.
