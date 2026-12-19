import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { db } from './db.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function createDesktopFallbackReport(runSummary = {}, reason = 'Email delivery failed') {
  const limit = Math.max(1, Number(process.env.MAX_DAILY_SHORTLIST || 10));
  const jobs = db.prepare("SELECT * FROM jobs WHERE fit_score >= ? ORDER BY fit_score DESC, discovered_at DESC LIMIT ?")
    .all(Number(process.env.MINIMUM_FIT_SCORE || 65), limit);
  const date = new Intl.DateTimeFormat('en-IN', { timeZone: process.env.TIMEZONE || 'Asia/Kolkata', dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  const rows = jobs.map(job => `<article class="job"><div class="score">${esc(job.priority)} · ${esc(job.fit_score)}/100</div><h2>${esc(job.title || 'Role title unavailable')}</h2><p><b>${esc(job.company || 'Company not specified')}</b> · ${esc(job.location || 'Location not specified')}</p><p>Status: ${esc(job.status)}</p><p><a href="${esc(job.url)}" target="_blank" rel="noopener">View job description / Apply</a></p><h3>Job description</h3><pre>${esc((job.description || 'Job description not available from source.').slice(0, 15000))}</pre></article>`).join('\n');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Job Search Brief</title><style>body{font:15px/1.5 Arial,sans-serif;max-width:900px;margin:36px auto;padding:0 18px;color:#202124;background:#f7f8fa}.job{background:white;border:1px solid #ddd;border-radius:10px;padding:20px;margin:18px 0}.score{font-weight:bold;color:#135e36}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.5 Arial,sans-serif;background:#f5f5f5;padding:12px;border-radius:6px}a{color:#1558b0}</style></head><body><h1>Your AI Job Search Brief</h1><p>${esc(date)}</p><p>Discovered: ${esc(runSummary.found ?? 'n/a')} · Analysed: ${esc(runSummary.analysed ?? 'n/a')}</p><p><b>Email delivery failed:</b> ${esc(reason)}</p><p>New companies added: ${esc((runSummary.companiesAdded || []).join(', ') || 'None')}</p>${rows || '<p>No roles met your shortlist threshold today.</p>'}<p>Review application drafts in your local dashboard. No application has been submitted.</p></body></html>`;
  const desktop = path.join(os.homedir(), 'Desktop');
  const targetDir = process.env.FALLBACK_REPORT_DIR || desktop;
  fs.mkdirSync(targetDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(targetDir, `AI-Job-Search-Brief-${stamp}.html`);
  fs.writeFileSync(filePath, html, 'utf8');
  return { created: true, path: filePath, count: jobs.length };
}
