#!/usr/bin/env node
/**
 * SQL lint for hand-written SQL that is run in phpMyAdmin on the live server (rules: backend/database/sql/README.md).
 *
 *   node tools/sql-lint.mjs              lint every *.sql file in the repository
 *   node tools/sql-lint.mjs a.sql b.sql  lint these files
 *   node tools/sql-lint.mjs --self-test  prove each rule is caught
 *
 * Database name: SQL_DB_NAME (default below). Exit code 1 when any problem is found.
 *
 * Rules
 *  1. Never mention information_schema (phpMyAdmin then switches the session to that database).
 *  2. Never a database dump: no /*! or /*M! comments, no SET, LOCK, UNLOCK, DELIMITER or USE statements.
 *  3. No CREATE DATABASE or DROP DATABASE.
 *  4. Every table is written `db`.`table` with backticks and the right database name.
 * Known limits: the second and later tables of an old-style comma join ("FROM a, b") and CTE names are not checked.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const DB = process.env.SQL_DB_NAME || 'tbhonecom_tbhonebd';
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', '.next', 'out', 'storage']);

/** Blank out string literals and comments (same length, newlines kept) so line numbers stay right. */
function stripLiteralsAndComments(sql, problems) {
  const out = sql.split('');
  const blank = (from, to) => { for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' '; };
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    const two = sql.slice(i, i + 2);
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < sql.length && sql[j] !== c) j += sql[j] === '\\' ? 2 : 1;
      blank(i + 1, j);
      i = j + 1;
    } else if (two === '/*') {
      if (/^\/\*M?!/.test(sql.slice(i, i + 4))) problems.push({ at: i, msg: 'dump-style /*! ... */ comment (rule 2)' });
      const j = sql.indexOf('*/', i + 2);
      const end = j === -1 ? sql.length : j + 2;
      blank(i, end);
      i = end;
    } else if (two === '--' || c === '#') {
      const j = sql.indexOf('\n', i);
      const end = j === -1 ? sql.length : j;
      blank(i, end);
      i = end;
    } else i++;
  }
  return out.join('');
}

const REF = '(`[^`]+`(?:\\s*\\.\\s*`[^`]+`)?|[A-Za-z0-9_$@]+(?:\\s*\\.\\s*(?:`[^`]+`|[A-Za-z0-9_$]+))?|\\()';
const TABLE_KEYWORDS = new RegExp(`\\b(FROM|JOIN|INTO|UPDATE|TABLE|REFERENCES|TRUNCATE)\\s+(?:TABLE\\s+)?(?:IF\\s+(?:NOT\\s+)?EXISTS\\s+)?${REF}`, 'gi');
const INDEX_ON = new RegExp(`\\bINDEX\\s+[\`\\w$]+\\s+ON\\s+${REF}`, 'gi');
const RENAME_TO = new RegExp(`\\bRENAME\\s+TABLE\\s+${REF}\\s+TO\\s+${REF}`, 'gi');

export function lint(sql) {
  const problems = [];
  if (/information_schema/i.test(sql)) {
    const at = sql.search(/information_schema/i);
    problems.push({ at, msg: 'mentions information_schema (rule 1)' });
  }
  const code = stripLiteralsAndComments(sql, problems);

  // Statement starts (split on semicolons; DELIMITER is caught line by line because it has none).
  let start = 0;
  for (const part of code.split(';')) {
    const lead = part.match(/^\s*/)[0].length;
    const word = (part.slice(lead).match(/^[A-Za-z]+/) || [''])[0].toUpperCase();
    if (['SET', 'LOCK', 'UNLOCK', 'USE'].includes(word)) problems.push({ at: start + lead, msg: `${word} statement: dumps and session changes are not allowed (rule 2)` });
    if (/^\s*(CREATE|DROP)\s+(DATABASE|SCHEMA)\b/i.test(part)) problems.push({ at: start + lead, msg: 'CREATE/DROP DATABASE is not allowed (rule 3)' });
    start += part.length + 1;
  }
  for (const m of code.matchAll(/^[ \t]*DELIMITER\b/gim)) problems.push({ at: m.index, msg: 'DELIMITER: dumps and stored-routine scripts are not allowed (rule 2)' });

  const check = (ref, at) => {
    if (ref === '(' || /^dual$/i.test(ref) || ref.startsWith('@')) return; // subquery, DUAL, SELECT ... INTO @variable
    const q = ref.match(/^`([^`]+)`\s*\.\s*`([^`]+)`$/);
    if (!q) problems.push({ at, msg: `table ${ref.replace(/\s+/g, '')} must be written \`${DB}\`.\`table\` (rule 4)` });
    else if (q[1] !== DB) problems.push({ at, msg: `table ${ref.replace(/\s+/g, '')} is in database "${q[1]}", expected "${DB}" (rule 4)` });
  };
  for (const m of code.matchAll(TABLE_KEYWORDS)) {
    const before = code.slice(Math.max(0, m.index - 20), m.index);
    // "ON UPDATE CASCADE", "ON DUPLICATE KEY UPDATE col = ...", "FOR UPDATE SKIP LOCKED" are not table references.
    if (/^UPDATE$/i.test(m[1]) && /\b(ON|KEY|FOR)\s*$/i.test(before)) continue;
    check(m[2], m.index);
  }
  for (const m of code.matchAll(INDEX_ON)) check(m[1], m.index);
  for (const m of code.matchAll(RENAME_TO)) check(m[2], m.index);
  return problems;
}

function lineOf(text, at) {
  return text.slice(0, at).split('\n').length;
}

function findSqlFiles(dir, root = dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) findSqlFiles(p, root, out);
    else if (name.toLowerCase().endsWith('.sql')) out.push(relative(root, p));
  }
  return out;
}

function selfTest() {
  const q = (t) => `\`${DB}\`.\`${t}\``;
  const good = `-- comments and 'strings with ; and FROM users' are fine
INSERT INTO ${q('users')} (\`email\`) VALUES ('a@example.test');
UPDATE ${q('users')} SET \`ward\` = 'Ward 4' WHERE \`id\` = 1;
ALTER TABLE ${q('role_assignments')} ADD COLUMN \`x\` INT NULL, ADD CONSTRAINT \`fk\` FOREIGN KEY (\`x\`) REFERENCES ${q('users')} (\`id\`) ON UPDATE CASCADE;
CREATE TABLE IF NOT EXISTS ${q('t')} (\`id\` INT, \`at\` TIMESTAMP NULL DEFAULT NULL);
SELECT COUNT(*) FROM ${q('users')} u JOIN ${q('consents')} c ON c.user_id = u.id WHERE u.id IN (SELECT user_id FROM ${q('role_assignments')});
INSERT INTO ${q('t')} (\`id\`) VALUES (1) ON DUPLICATE KEY UPDATE \`id\` = 2;
CREATE INDEX \`i\` ON ${q('t')} (\`id\`);
SELECT 1 FROM DUAL;`;
  const bad = [
    ['SELECT * FROM information_schema.tables;', 'information_schema'],
    ['/*!40101 SET NAMES utf8 */;', '/*!'],
    ['/*M!999999 sandbox */;', '/*!'],
    ['SET FOREIGN_KEY_CHECKS = 0;', 'SET statement'],
    ['LOCK TABLES `x` WRITE;', 'LOCK statement'],
    ['USE `other`;', 'USE statement'],
    ['DELIMITER $$', 'DELIMITER'],
    ['DROP DATABASE `x`;', 'DROP DATABASE'],
    ['SELECT * FROM users;', 'table users'],
    ['UPDATE users SET a = 1;', 'table users'],
    [`DELETE FROM \`other_db\`.\`users\`;`, 'expected'],
    ['INSERT INTO `users` (a) VALUES (1);', 'table `users`'],
    [`SELECT * FROM ${q('a')} JOIN consents ON 1 = 1;`, 'table consents'],
    ['CREATE INDEX i ON users (id);', 'table users'],
    [`RENAME TABLE ${q('a')} TO b;`, 'table b'],
    ['TRUNCATE users;', 'table users'],
  ];
  let failed = 0;
  const gp = lint(good);
  if (gp.length) { failed++; console.error('good SQL was rejected:', gp.map((p) => p.msg)); }
  for (const [sql, expect] of bad) {
    const ps = lint(sql);
    if (!ps.some((p) => p.msg.includes(expect))) { failed++; console.error(`not caught (${expect}): ${sql}`, ps.map((p) => p.msg)); }
  }
  console.log(failed ? `self-test FAILED (${failed})` : `self-test passed: 1 valid script accepted, ${bad.length} rule breaks caught`);
  process.exit(failed ? 1 : 0);
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) selfTest();
else {
  const root = process.cwd();
  const files = args.length ? args : findSqlFiles(root);
  let total = 0;
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const p of lint(text)) {
      total++;
      console.log(`${f}:${lineOf(text, p.at)}: ${p.msg}`);
    }
  }
  console.log(`${files.length} SQL file(s) checked for database "${DB}", ${total} problem(s).`);
  process.exit(total ? 1 : 0);
}
