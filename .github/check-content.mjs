// Checks the published content, without any package: every link to a file in
// this repository exists, and every script inside an HTML page is valid
// JavaScript. Does not visit web addresses, so another site cannot turn CI red.
//
//   node .github/check-content.mjs [folder]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { Script } from 'node:vm';

const root = resolve(process.argv[2] ?? '.');
const files = readdirSync(root, { recursive: true })
  .filter(file => !/^\.|node_modules/.test(file) && ['.md', '.html'].includes(extname(file)));
const problems = [];

for (const file of files) {
  const path = join(root, file);
  const text = readFileSync(path, 'utf8');
  // The code of a script can look like a link, so read only the tag itself.
  const markup = text.replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1');
  const links = [
    ...(extname(file) === '.md' ? markup.matchAll(/\]\(\s*<?([^)\s>]+)/g) : []),
    ...markup.matchAll(/<[^>]*\s(?:href|src)\s*=\s*["']([^"']+)["']/gi),
  ].map(match => match[1]);
  for (const link of links) {
    if (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(link)) continue;
    const target = decodeURIComponent(link.split(/[?#]/)[0]);
    const found = target.startsWith('/') ? join(root, target) : join(dirname(path), target);
    if (!existsSync(found)) problems.push(`${file}: the link ${link} leads to no file`);
  }
  if (extname(file) !== '.html') continue;
  for (const [, attributes, code] of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    // Only classic scripts: a module or a data block is not a vm.Script.
    if (/\b(src|type)\s*=/i.test(attributes)) continue;
    try { new Script(code, { filename: relative(root, path) }); }
    catch (error) { problems.push(`${file}: a script is not valid: ${error.message}`); }
  }
}

console.log(`Checked ${files.length} files.`);
if (!files.length) problems.push('Found no .md or .html file to check.');
problems.forEach(problem => console.error(problem));
process.exitCode = problems.length ? 1 : 0;
