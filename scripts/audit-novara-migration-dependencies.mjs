#!/usr/bin/env node
/**
 * Read-only inventory of NOVARA SQL change files.
 *
 * This is a static aid, not a SQL parser and not an executable migration-order
 * generator. It reports explicit DDL and brittle function-text patch markers
 * so reviewers can inspect dependencies before designing a canonical baseline.
 */
import { readdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)), 'supabase/changes');

function unique(values) {
  return [...new Set(values)].sort();
}

export function analyzeMigrationContent(file, sql) {
  const createsFunctions = unique([...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z_][\w]*)\s*\(/gi)].map(m => m[1]));
  const statements = {
    createsTables: unique([...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-z_][\w]*)/gi)].map(m => m[1])),
    altersTables: unique([...sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z_][\w]*)/gi)].map(m => m[1])),
    dropsTables: unique([...sql.matchAll(/drop\s+table\s+(?:if\s+exists\s+)?(?:public\.)?([a-z_][\w]*)/gi)].map(m => m[1])),
    createsFunctions: unique([...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z_][\w]*)\s*\(/gi)].map(m => m[1])),
    replacesFunctionDefinitions: unique([...sql.matchAll(/pg_get_functiondef\s*\(/gi)].map(() => 'pg_get_functiondef')),
    referencedFunctions: unique([...sql.matchAll(/(?:public\.)?(novara_[a-z_][\w]*)\s*\(/gi)].map(m => m[1]).filter(name => !createsFunctions.includes(name))),
    configSeeds: unique([...sql.matchAll(/insert\s+into\s+(?:public\.)?(novara_[a-z_][\w]*(?:config|schedule|economy)[a-z_]*)/gi)].map(m => m[1])),
    securityMarkers: unique([
      ...(/enable\s+row\s+level\s+security/gi.test(sql) ? ['rls-enable'] : []),
      ...(/security\s+definer/gi.test(sql) ? ['security-definer'] : []),
      ...(/set\s+search_path\s*=\s*['"]{0,1}['"]{0,1}/gi.test(sql) ? ['search-path-setting'] : []),
      ...(/revoke\s+all|revoke\s+execute/gi.test(sql) ? ['revoke'] : []),
      ...(/grant\s+execute/gi.test(sql) ? ['grant-execute'] : []),
    ]),
  };

  return {
    file,
    bytes: Buffer.byteLength(sql, 'utf8'),
    transactionWrapped: /^\s*begin\s*;/i.test(sql) && /commit\s*;\s*$/i.test(sql),
    usesDynamicSql: /\bexecute\s+(?:format\s*\(|[a-z_])/i.test(sql),
    patchesExistingFunctionText: /pg_get_functiondef\s*\(/i.test(sql),
    usesCatalogIntrospection: /pg_catalog\.|information_schema\.|pg_get_functiondef|pg_proc|pg_class/i.test(sql),
    statements,
  };
}

export async function collectMigrationInventory(directory = ROOT) {
  const names = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
  const inventory = [];
  for (const name of names) {
    const sql = await readFile(join(directory, name), 'utf8');
    inventory.push(analyzeMigrationContent(name, sql));
  }
  return inventory;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const inventory = await collectMigrationInventory(process.argv[2] ? resolve(process.argv[2]) : ROOT);
  const summary = {
    warning: 'Static markers only; this output is not a validated execution order or proof of SQL dependencies.',
    fileCount: inventory.length,
    functionTextPatchFiles: inventory.filter(item => item.patchesExistingFunctionText).map(item => item.file),
    dynamicSqlFiles: inventory.filter(item => item.usesDynamicSql).map(item => item.file),
    files: inventory,
  };
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
}
