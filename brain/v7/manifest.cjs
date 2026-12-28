'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  { createHash } = require('node:crypto');
// Read only an explicitly chosen offline snapshot. Never follow links or include file contents.
function manifest(root) {
  if (
    !path.isAbsolute(root) ||
    path.resolve(root) !== root ||
    fs.realpathSync(root) !== root ||
    root === path.parse(root).root ||
    !fs.statSync(root).isDirectory()
  )
    throw Error('Invalid snapshot');
  const result = Object.create(null);
  let bytes = 0,
    entries = 0;
  function walk(dir, depth) {
    if (depth > 40) throw Error('Too deep');
    for (const name of fs.readdirSync(dir).sort()) {
      if (++entries > 5000) throw Error('Too many files');
      const file = path.join(dir, name),
        stat = fs.lstatSync(file);
      if (stat.isSymbolicLink()) throw Error('No links');
      if (stat.isDirectory()) {
        walk(file, depth + 1);
        continue;
      }
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > 16777216 || (bytes += stat.size) > 134217728)
        throw Error('Invalid file or size');
      const key = path.relative(root, file).split(path.sep).join('/');
      result[key] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    }
  }
  walk(root, 0);
  return result;
}
module.exports = { manifest };
