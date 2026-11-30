// Empacota dist/ em release/marcador-<versão>.zip para enviar à Chrome Web Store / Edge Add-ons.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('public/manifest.json', 'utf8'));
const out = resolve('release', `marcador-${version}.zip`);
mkdirSync('release', { recursive: true });
rmSync(out, { force: true });

if (process.platform === 'win32') {
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', `Compress-Archive -Path 'dist/*' -DestinationPath '${out}'`],
    {
      stdio: 'inherit',
    },
  );
} else {
  execFileSync('zip', ['-qr', out, '.'], { cwd: 'dist', stdio: 'inherit' });
}
console.log(`Pacote: ${out}`);
