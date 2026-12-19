#!/usr/bin/env node
import 'dotenv/config';
import {ingestUrl} from './discovery.js';
import {runAgent} from './agent.js';
const [cmd,arg]=process.argv.slice(2);
if(cmd==='add'){if(!arg){console.error('Usage: npm run add -- https://...');process.exit(1);} const r=await ingestUrl(arg);console.log(r.added?'Job added':'Job already exists',r.title||'');}
else if(cmd==='search'){const r=await runAgent({webSearch:true,sendEmail:false});console.log(JSON.stringify(r,null,2));}
else if(cmd==='run'){const r=await runAgent();console.log(JSON.stringify(r,null,2));}
else {console.log('Commands:\n  npm start                 Start dashboard + daily scheduler\n  npm run add -- <job-url>  Add a job URL\n  npm run search            Search the web for roles at companies in config, then analyse\n  npm run run               Run feed discovery and AI analysis');}
