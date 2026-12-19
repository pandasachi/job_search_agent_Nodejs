# AI Job Search Agent — Node.js

Approval-first personal job-search agent using **Gemini 3.5 Flash-Lite** (`gemini-3.5-flash-lite`). It discovers jobs from configured public feeds and Greenhouse/Lever career boards, accepts individual job URLs, evaluates openings against the supplied master career profile, ranks them, prepares tailored application drafts, and emails a daily digest to `panda.sachi@gmail.com`.

It never submits applications, sends recruiter/referral messages, logs into portals, or accepts declarations. Approval in the dashboard means **approved for your own manual submission only**.

## 1. Requirements and setup

- Node.js 20 or newer (Node 22 recommended)
- A newly rotated Gemini API key
- SMTP credentials for the account used to send the digest

```bash
unzip ai-job-search-agent.zip
cd ai-job-search-agent
npm install
cp .env.example .env
```

Edit `.env`:

- Set `GEMINI_API_KEY` to a **new key**. A key pasted into chat must be considered exposed and must not be reused.
- Keep `GEMINI_MODEL=gemini-3.5-flash-lite`.
- Configure SMTP. For Gmail, use an App Password (not your normal Google password); enable 2-Step Verification first. `SMTP_USER` is the sending account; `DIGEST_TO` is the recipient.
- Set `ATS_BOARDS` to public career board identifiers you want monitored. Example: `greenhouse:companyslug,lever:companyslug`.
- Optionally set `JOB_FEEDS` to permitted RSS/Atom or JSON feeds (comma-separated).

The digest recipient is preconfigured as `panda.sachi@gmail.com`. No email can be sent until SMTP settings are configured and tested.

## 2. Start the agent

```bash
npm start
```

Open **http://localhost:3030**. The process runs discovery every day at **08:00 Asia/Kolkata** by default. Keep the process running (or run it under a process manager such as PM2) for scheduled execution.

Run immediately:

```bash
npm run run
```

Add a job URL manually:

```bash
npm run add -- https://company.example/careers/job/123
```

## 3. Target roles and company watchlist

Edit `config/job-search.json` to manage the target role families, priority levels, locations, seed companies, ATS board identifiers and public job feeds. The requested role families are configured with the six High-priority families and GCC Technology Leadership as Medium. The initial company watchlist contains Zoom, TriNet, Freshworks, HCLTech, Infosys, Wipro, Virtusa and SymphonyAI. Official careers links are stored with each seed company.

Company expansion is enabled by default. Once every seven days, Gemini proposes up to eight additional peer employers based on the target sectors and role families, then appends new names to `config/job-search.json` with a rationale and `monitoring: needs-source-configuration`. Duplicate names are skipped. These are AI-suggested candidates, not independently verified hiring leads. Review the additions periodically.

**Important distinction:** adding a company to the watchlist does not by itself mean its jobs are being crawled. Actual job ingestion still requires a supported public ATS board in `atsBoards`, an authorised feed in `jobFeeds`, or a job URL added manually. Company career-page links are retained as research/monitoring references; this version does not scrape every career site or bypass portal controls.

## 4. Discovery sources

### Greenhouse and Lever

Set `ATS_BOARDS` using provider and board slug. These connectors call public job-board endpoints:

```dotenv
ATS_BOARDS=greenhouse:exampleco,lever:anotherco
```

The board slug is the identifier in the company's hosted career-board URL. Check each company's official careers page to identify it.

### RSS / Atom / JSON feeds

Set `JOB_FEEDS` to public feeds you are authorised to access. JSON feeds should return an array (or `jobs`, `items`, or `results` array) with job URL, title, company, location, description and optional posted date.

### LinkedIn, Naukri and Instahyre

The package does not scrape behind logins or defeat CAPTCHA, rate limits or anti-bot controls. Use permitted integrations, official alerts forwarded to a feed/inbox, or add job URLs manually. Portal automation is deliberately not assumed.

## 5. Master profile

`data/profile.md` is pre-populated with the supplied master career profile. Review it carefully before running. Confirm dates, titles, metrics, client references, confidential details and claims. Only include information you are comfortable using in job applications. The model is instructed not to invent experience, but you must verify every generated document.

## 6. What the agent does

- Daily scheduled job discovery from configured feeds and ATS boards.
- Job extraction and deduplication by URL.
- Gemini analysis of the business problem, likely hiring-manager priorities, success outcomes, requirements, fit, gaps and risks.
- Weighted 0–100 score and A/B/C/D priority band.
- Tailored CV (Markdown), cover note, referral message and recruiter message for roles above the threshold.
- Dashboard review and job-specific approval/rejection state.
- Daily email digest with role details, JD text (up to 15,000 characters per role) and original job/application link.

## 7. Email digest

Default recipient: `panda.sachi@gmail.com`.

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`. For Gmail, create an App Password from Google Account security settings after enabling 2-Step Verification. Do not put your normal Gmail password in `.env`. The digest contains the role, fit score, location, JD excerpt and apply/source link. Full analysis and drafts are available in the local dashboard.

## 8. Important limitations

- The agent must be running at the scheduled time; this is a local package, not a hosted always-on service.
- Company coverage depends on the ATS boards and feeds you configure. It does not magically search every job portal.
- Some career pages are JavaScript-rendered or block automated retrieval; those need a permitted feed or manual URL.
- The first version produces CVs as Markdown, not formatted PDF/DOCX.
- The email digest includes a JD text (up to 15,000 characters per role) and the source/apply link.
- The dashboard is intended for local single-user use. Do not expose it to the public internet without authentication and HTTPS.

## 9. Security and approval

- `.env`, SQLite database and generated outputs are local and git-ignored.
- Never commit API keys, SMTP app passwords or personal career files.
- No automatic application submission or outbound recruiter/referral messaging is implemented.
- Review generated claims, metrics and client disclosures before manual submission.

### Email failure fallback

If the daily digest cannot be sent (including missing SMTP settings or an SMTP error), the agent automatically writes a timestamped `AI-Job-Search-Brief-*.html` report to the current user's Desktop. Open the HTML file in a browser to review the shortlist, job descriptions and apply links. To use another folder, set `FALLBACK_REPORT_DIR` in `.env` to an absolute path. The fallback runs when email delivery is enabled; it does not run when `EMAIL_DIGEST_ENABLED=false` or when the agent is invoked with email sending disabled.


## Automatic web search (no URLs needed)

Open the dashboard and click **🔎 Search web for matching roles**. The agent reads the `companies` list in `config/job-search.json`, uses Gemini with Google Search grounding to find open roles at each company that match your `roleFamilies` and `search` locations, verifies the links, de-duplicates by URL, then scores them against your profile. Also available as `npm run search`, and it runs inside the daily scheduled run unless you turn it off.

Configure it in the same file:

```json
"webSearch": { "enabled": true, "includeInDailyRun": true, "maxResultsPerCompany": 5, "postedWithinDays": 30, "verifyLinks": true, "extraInstruction": "" },
"companies": ["Salesforce", {"name": "Zoom", "careersUrl": "https://www.careers.zoom.us/"}, {"name": "Paused Co", "enabled": false}]
```

Companies can be plain strings or objects; set `"enabled": false` to skip one. You can also add/remove companies from the dashboard. Results come from web search, so always open the source link to confirm a role is still live before applying.
