const fs = require('fs');
const path = require('path');

function getFiles(dir, files = []) {
  const list = fs.readdirSync(dir);
  for (const file of list) {
    const filePath = path.join(dir, file);
    if (fs.statSync(filePath).isDirectory()) {
      getFiles(filePath, files);
    } else if (filePath.endsWith('.tsx') || filePath.endsWith('.ts')) {
      files.push(filePath);
    }
  }
  return files;
}

const files = getFiles('src/components');
const i18nContent = fs.readFileSync('src/i18n.ts', 'utf8');

const regex = /t\(['"]([^'"]+)['"]\)/g;
const keysUsed = new Set();

files.forEach(file => {
  const content = fs.readFileSync(file, 'utf8');
  let match;
  while ((match = regex.exec(content)) !== null) {
    keysUsed.add(match[1]);
  }
});

const missing = [];
for (const key of keysUsed) {
  const propName = key.split('.').pop();
  if (!i18nContent.includes(` ${propName}:`) && !i18nContent.includes(`\n        ${propName}:`)) {
    missing.push(key);
  }
}

console.log("Missing keys:");
console.log(missing.join('\n'));
