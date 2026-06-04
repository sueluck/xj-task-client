import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const src = path.join(rootDir, 'assets', 'icon.jpg');
const out = path.join(rootDir, 'assets', 'icon.ico');

if (!fs.existsSync(src)) {
  console.error(`Source image not found: ${src}`);
  process.exit(1);
}

const script = `
from PIL import Image
img = Image.open(r"${src.replace(/\\/g, '\\\\')}").convert('RGB')
img = img.resize((256, 256), Image.Resampling.LANCZOS)
sizes = [(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)]
icons = [img.resize(s, Image.Resampling.LANCZOS) for s in sizes]
icons[0].save(r"${out.replace(/\\/g, '\\\\')}", format='ICO', sizes=[(i.width, i.height) for i in icons], append_images=icons[1:])
print('ok')
`;

execFileSync('python', ['-c', script], { stdio: 'inherit' });
console.log(`Generated square icon: ${out}`);
