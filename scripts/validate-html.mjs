#!/usr/bin/env node
import fs from 'node:fs';
import vm from 'node:vm';

const file = process.argv[2] || 'index.html';
if (!fs.existsSync(file)) {
  console.error('FAIL: Required frontend file not found: ' + file);
  process.exit(1);
}
const html = fs.readFileSync(file, 'utf8');
const failures = [];
const pass = (message) => console.log('PASS: ' + message);
const fail = (message) => failures.push(message);

if (!/<html\b/i.test(html) || !/<body\b/i.test(html)) fail('HTML document must include html and body elements');
else pass('HTML document structure markers found');

const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).filter((s) => s.trim());
if (!scripts.length) fail('No inline JavaScript blocks found');
for (let i = 0; i < scripts.length; i++) {
  try {
    new vm.Script(scripts[i], { filename: file + ':inline-script-' + (i + 1) });
    pass('Inline JavaScript block ' + (i + 1) + ' parses');
  } catch (error) {
    fail('Inline JavaScript block ' + (i + 1) + ': ' + error.message);
  }
}

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
const seen = new Set();
const duplicates = new Set();
for (const id of ids) {
  if (seen.has(id)) duplicates.add(id);
  seen.add(id);
}
if (duplicates.size) fail('Duplicate HTML IDs: ' + [...duplicates].join(', '));
else pass('No duplicate IDs across ' + ids.length + ' elements');

const requiredCloudflareIds = ['page-cloudflare', 'cfRefreshBtn', 'cfConnectionStatus', 'cfWorkerCount', 'cfLastChecked', 'cfWorkerList', 'cfDiagnostic'];
for (const id of requiredCloudflareIds) {
  if (!ids.includes(id)) fail('Cloudflare dashboard element missing: #' + id);
}
if (requiredCloudflareIds.every((id) => ids.includes(id))) pass('Cloudflare monitoring page has all required UI elements');

const unsafePatterns = [
  { label: 'private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: 'Supabase service-role secret assignment', regex: /(?:service_role|SUPABASE_SERVICE_ROLE_KEY)\s*[:=]\s*['"][^'"]{20,}['"]/i },
  { label: 'Cloudflare API token assignment', regex: /CLOUDFLARE_API_TOKEN\s*[:=]\s*['"][^'"]{20,}['"]/i }
];
for (const pattern of unsafePatterns) {
  if (pattern.regex.test(html)) fail('Possible exposed secret detected: ' + pattern.label);
}
if (!unsafePatterns.some((p) => p.regex.test(html))) pass('No high-confidence private-key/service-role/Cloudflare-token patterns detected');

if (failures.length) {
  for (const message of failures) console.error('FAIL: ' + message);
  console.error('\nValidation failed with ' + failures.length + ' issue(s).');
  process.exit(1);
}
console.log('\nNEXUS frontend baseline validation passed.');
