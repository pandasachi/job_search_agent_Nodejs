import { db } from './db.js';
import { analyseJob, draftPackage } from './ai.js';
import { ingestFeeds } from './discovery.js';
import { searchWebForRoles } from './websearch.js';
import { sendDigest } from './email.js';
import { readConfig, addDiscoveredCompanies } from './config.js';
import { suggestPeerCompanies } from './ai.js';
import { createDesktopFallbackReport } from './fallback-report.js';
import fs from 'node:fs';
export async function runAgent({ sendEmail = true, webSearch } = {}) {
  const run = db.prepare('INSERT INTO runs DEFAULT VALUES').run(); let analysed = 0, errors = [];
  const cfg = readConfig();
  let companiesAdded = [];
  if (cfg.companyDiscovery?.enabled && cfg.companyDiscovery?.autoAdd) {
    const statePath = 'data/company-discovery-state.json';
    let lastRun = 0;
    try { lastRun = JSON.parse(fs.readFileSync(statePath, 'utf8')).lastRun || 0; } catch {}
    const intervalMs = Number(cfg.companyDiscovery.runEveryDays || 7) * 86400000;
    if (Date.now() - lastRun >= intervalMs) {
      try { companiesAdded = addDiscoveredCompanies(await suggestPeerCompanies());
        fs.writeFileSync(statePath, JSON.stringify({ lastRun: Date.now(), companiesAdded: companiesAdded.map(c => c.name) }, null, 2));
      } catch (e) { errors.push(`Company watchlist expansion: ${e.message}`); }
    }
  }
  const feed = await ingestFeeds(); errors.push(...feed.errors);
  // Web search: explicit button/CLI (webSearch:true) or the daily run when enabled in config.
  const wsCfg = cfg.webSearch || {};
  const doSearch = webSearch === undefined ? (wsCfg.enabled !== false && wsCfg.includeInDailyRun !== false) : webSearch;
  let web = null;
  if (doSearch) {
    try { web = await searchWebForRoles(); errors.push(...web.errors); feed.count += web.added; }
    catch (e) { errors.push(`Web search: ${e.message}`); }
  }
  const jobs = db.prepare("SELECT * FROM jobs WHERE status IN ('discovered','analysed') ORDER BY discovered_at DESC").all();
  for (const job of jobs) {
    try {
      if (!job.description || job.description.length < 100) {
        try { const { fetchUrl } = await import('./discovery.js'); const page = await fetchUrl(job.url); if (page.description) db.prepare('UPDATE jobs SET description=?,title=CASE WHEN title=\'\' THEN ? ELSE title END WHERE id=?').run(page.description, page.title || '', job.id); }
        catch (e) { errors.push(`${job.url}: JD fetch: ${e.message}`); }
      }
      const refreshed = db.prepare('SELECT * FROM jobs WHERE id=?').get(job.id);
      const a = await analyseJob(refreshed); let pkg = null;
      if (a.fit_score >= Number(process.env.MINIMUM_FIT_SCORE || 65)) pkg = await draftPackage(refreshed, a);
      db.prepare('UPDATE jobs SET analysis_json=?,fit_score=?,priority=?,status=?,package_json=? WHERE id=?').run(JSON.stringify(a), a.fit_score, a.priority, pkg ? 'awaiting_approval' : 'analysed', pkg ? JSON.stringify(pkg) : null, job.id); analysed++;
    } catch (e) { errors.push(`${job.url}: ${e.message}`); }
  }
  const summary = { found: feed.count, webSearch: web && { companies: web.companies, found: web.found, added: web.added, perCompany: web.perCompany }, analysed, companiesAdded: companiesAdded.map(c => c.name), errors };
  db.prepare('UPDATE runs SET finished_at=CURRENT_TIMESTAMP,found=?,analysed=?,errors=? WHERE id=?').run(feed.count, analysed, errors.join('\n'), run.lastInsertRowid);
  if (sendEmail && String(process.env.EMAIL_DIGEST_ENABLED || 'true') === 'true') {
    try { summary.email = await sendDigest(summary); } catch (e) { summary.email = { sent: false, reason: e.message }; errors.push(`Email: ${e.message}`); }
    if (!summary.email?.sent) {
      try {
        summary.fallbackReport = createDesktopFallbackReport(summary, summary.email?.reason || 'Email delivery failed');
      } catch (e) {
        summary.fallbackReport = { created: false, reason: e.message };
        errors.push(`Desktop fallback report: ${e.message}`);
      }
    }
  }
  return summary;
}
