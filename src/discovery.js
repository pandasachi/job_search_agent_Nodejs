import { addJob } from './db.js';
import { load } from 'cheerio';
import { readConfig } from './config.js';
const headers = { 'user-agent': 'Mozilla/5.0 (compatible; PersonalJobSearchAgent/1.0; +https://localhost)' };

export async function fetchUrl(url) {
  const u = new URL(url);
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Only http(s) URLs are supported');
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(25000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = res.headers.get('content-type') || '';
  const body = await res.text();
  if (type.includes('json') || body.trim().startsWith('{')) {
    const j = JSON.parse(body); return typeof j === 'string' ? { description: j } : { title: j.title || j.name || '', description: j.description || j.text || JSON.stringify(j) };
  }
  const $ = load(body); $('script,style,noscript,nav,footer,header,form').remove();
  return { title: $('h1').first().text().trim() || $('title').text().trim(), description: ($('main').text().trim() || $('article').text().trim() || $('[class*=description]').text().trim() || $('body').text().trim()).replace(/\s+/g, ' ').slice(0, 40000) };
}
export async function ingestUrl(url, source = 'manual') {
  const page = await fetchUrl(url); const added = addJob({ url, source, title: page.title || '', description: page.description || '' });
  return { added, ...page };
}
function addFeedJob(x, source) {
  const url = x.url || x.apply_url || x.absolute_url || x.hostedUrl || x.link;
  if (!url) return false;
  return addJob({ url, source, title: x.title || x.text || x.name || '', company: x.company || x.company_name || '', location: x.location?.name || x.location || '', description: x.description || x.content || x.body || x.text || '', posted_at: x.posted_at || x.created_at || x.updated_at || x.published_at || '' });
}
async function ingestGenericFeed(url) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(25000) }); if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.text();
  if ((res.headers.get('content-type') || '').includes('json') || body.trim().startsWith('[')) {
    const parsed = JSON.parse(body); const arr = Array.isArray(parsed) ? parsed : (parsed.jobs || parsed.items || parsed.results || []); return arr.reduce((n, x) => n + Number(addFeedJob(x, url)), 0);
  }
  const $ = load(body, { xmlMode: true }); let n = 0;
  $('item,entry').each((_, el) => { const e = $(el); const link = e.find('link').first().attr('href') || e.find('link').first().text().trim(); if (link) n += Number(addFeedJob({ url: link, title: e.find('title').text(), description: e.find('description,summary,content').text(), posted_at: e.find('pubDate,published,updated').first().text() }, url)); }); return n;
}
async function ingestAtsBoards() {
  const cfgBoards = (readConfig().atsBoards || []).map(x => typeof x === 'string' ? x : `${x.provider}:${x.slug}`);
  const boards = [...new Set([...cfgBoards, ...(process.env.ATS_BOARDS || '').split(',').map(s => s.trim()).filter(Boolean)])]; let count = 0, errors = [];
  for (const board of boards) {
    try {
      const [provider, slug] = board.split(':'); if (!provider || !slug) throw new Error('Use provider:board-slug');
      let url, map;
      if (provider.toLowerCase() === 'greenhouse') { url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`; map = j => ({ url: j.absolute_url, title: j.title, company: slug, location: j.location?.name, description: j.content, posted_at: j.updated_at }); }
      else if (provider.toLowerCase() === 'lever') { url = `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`; map = j => ({ url: j.hostedUrl, title: j.text, company: slug, location: j.categories?.location, description: [j.descriptionPlain, j.additional].filter(Boolean).join('\n'), posted_at: j.createdAt ? new Date(j.createdAt).toISOString() : '' }); }
      else throw new Error('Supported ATS providers: greenhouse, lever');
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = await r.json(); for (const j of (data.jobs || data || [])) count += Number(addFeedJob(map(j), `${provider}:${slug}`));
    } catch (e) { errors.push(`${board}: ${e.message}`); }
  }
  return { count, errors };
}
export async function ingestFeeds() {
  const cfgFeeds = readConfig().jobFeeds || [];
  const feeds = [...new Set([...cfgFeeds, ...(process.env.JOB_FEEDS || '').split(',').map(x => x.trim()).filter(Boolean)])]; let count = 0, errors = [];
  for (const url of feeds) { try { count += await ingestGenericFeed(url); } catch (e) { errors.push(`${url}: ${e.message}`); } }
  const ats = await ingestAtsBoards(); return { count: count + ats.count, errors: [...errors, ...ats.errors] };
}
