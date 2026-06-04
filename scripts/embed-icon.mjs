import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rcedit } from 'rcedit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
const iconPath = path.join(rootDir, 'assets', 'icon.ico');
const productName = pkg.build.productName;
const appExe = path.join(rootDir, 'dist', 'win-unpacked', `${productName}.exe`);

if (!fs.existsSync(iconPath)) {
  console.error(`Icon not found: ${iconPath}`);
  process.exit(1);
}

if (!fs.existsSync(appExe)) {
  console.error(`App executable not found: ${appExe}`);
  process.exit(1);
}

await rcedit(appExe, { icon: iconPath });
console.log(`Embedded icon: ${appExe}`);
