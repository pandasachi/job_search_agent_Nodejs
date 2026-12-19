import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
const dir = path.resolve('data'); fs.mkdirSync(dir,{recursive:true});
export const db = new Database(path.join(dir,'agent.db'));
db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS jobs (
 id INTEGER PRIMARY KEY, url TEXT UNIQUE NOT NULL, source TEXT, title TEXT, company TEXT, location TEXT,
 description TEXT, posted_at TEXT, discovered_at TEXT DEFAULT CURRENT_TIMESTAMP,
 analysis_json TEXT, fit_score INTEGER DEFAULT 0, priority TEXT DEFAULT 'D', status TEXT DEFAULT 'discovered',
 package_json TEXT, notes TEXT
);`);
db.exec(`CREATE TABLE IF NOT EXISTS runs(id INTEGER PRIMARY KEY, started_at TEXT DEFAULT CURRENT_TIMESTAMP, finished_at TEXT, found INTEGER DEFAULT 0, analysed INTEGER DEFAULT 0, errors TEXT);`);
export function addJob(job){
 const stmt=db.prepare('INSERT OR IGNORE INTO jobs(url,source,title,company,location,description,posted_at) VALUES(@url,@source,@title,@company,@location,@description,@posted_at)');
 return stmt.run({...job,source:job.source||'manual',title:job.title||'',company:job.company||'',location:job.location||'',description:job.description||'',posted_at:job.posted_at||''}).changes>0;
}
