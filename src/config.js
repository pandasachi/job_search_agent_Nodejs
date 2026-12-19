import fs from 'node:fs';
import path from 'node:path';
const configPath = path.resolve('config/job-search.json');
export function readConfig() { return JSON.parse(fs.readFileSync(configPath, 'utf8')); }
export function writeConfig(config) { fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`); }

// Companies may be written as plain strings ("Acme") or objects ({name, careersUrl, ...}).
export function normaliseCompany(c) {
  if (typeof c === 'string') return { name: c.trim() };
  return c && typeof c === 'object' ? { ...c, name: String(c.name || '').trim() } : { name: '' };
}
export function getCompanies(config = readConfig()) {
  return (config.companies || []).map(normaliseCompany).filter(c => c.name && c.enabled !== false);
}
export function addCompany(name, careersUrl) {
  const config = readConfig(); name = String(name || '').trim();
  if (!name) throw new Error('Company name is required');
  config.companies = config.companies || [];
  if (config.companies.some(c => normaliseCompany(c).name.toLowerCase() === name.toLowerCase())) return false;
  config.companies.push({ name, type: 'user', careersUrl: careersUrl?.trim() || null, source: 'user', monitoring: 'web-search' });
  writeConfig(config); return true;
}
export function removeCompany(name) {
  const config = readConfig(); const before = (config.companies || []).length;
  config.companies = (config.companies || []).filter(c => normaliseCompany(c).name.toLowerCase() !== String(name).toLowerCase());
  writeConfig(config); return before !== config.companies.length;
}
export function addDiscoveredCompanies(items) {
  const config = readConfig();
  config.companies = config.companies || [];
  const known = new Set(config.companies.map(c => normaliseCompany(c).name.toLowerCase()));
  const added = [];
  for (const item of items) {
    const name = String(item.name || '').trim();
    if (!name || known.has(name.toLowerCase())) continue;
    const entry = {
      name,
      type: 'discovered',
      source: 'Gemini peer-company discovery',
      rationale: String(item.rationale || 'Potential peer employer based on target role families and sectors.'),
      careersUrl: item.careersUrl || null,
      monitoring: 'web-search',
      discoveredAt: new Date().toISOString()
    };
    config.companies.push(entry); known.add(name.toLowerCase()); added.push(entry);
  }
  if (added.length) writeConfig(config);
  return added;
}
