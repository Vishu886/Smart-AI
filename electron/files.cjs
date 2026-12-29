/** Small JSON files that are never left half written. */
const fs = require('fs');

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  const part = `${file}.${process.pid}.part`;
  fs.writeFileSync(part, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(part, file);
}

module.exports = { readJson, writeJson };
