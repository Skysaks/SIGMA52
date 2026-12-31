// Prépare une page autonome pour GitHub Pages : ajoute la politique de sécurité (CSP) et refuse toute page qui n'en a pas.
//   node publier.mjs <page source> <page publiée> [<source> <publiée> …]
// La page publiée ne charge rien et n'envoie rien : même en cas d'injection, aucune donnée locale ne peut partir.
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CSP = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  "img-src 'self' data: blob:", 'media-src data: blob:', 'font-src data:', "worker-src 'self' blob:", "manifest-src 'self'",
  'connect-src data: blob:', "base-uri 'none'", "form-action 'none'",
].join('; ');

// Application installable : manifeste, icônes et copie hors ligne (dossier web/), posés à côté de la page.
const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const APPLI = `<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="apple-touch-icon.png">\n<link rel="icon" href="icone-192.png">\n<meta name="theme-color" content="#6E1A2D">\n<script>if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});</script>`;

const args = process.argv.slice(2);
if (!args.length || args.length % 2) throw new Error('usage : node publier.mjs <source> <publiée> …');
for (let i = 0; i < args.length; i += 2) {
  const [source, sortie] = [args[i], args[i + 1]];
  let html = readFileSync(source, 'utf8');
  if (!/http-equiv="Content-Security-Policy"/i.test(html.slice(0, 5000))) {
    const avec = html.replace(/<meta charset="?utf-8"?\s*\/?>/i, (m) => `${m}\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n${APPLI}`);
    if (avec === html) throw new Error(`${source} : balise <meta charset> introuvable, politique de sécurité non posée`);
    html = avec;
  }
  if (!/^\s*<!doctype html>/i.test(html)) html = `<!doctype html>\n${html}`;
  mkdirSync(dirname(sortie), { recursive: true });
  writeFileSync(sortie, html);
  for (const f of readdirSync(WEB)) copyFileSync(join(WEB, f), join(dirname(sortie), f));
  console.log(`✓ ${source} → ${sortie}`);
}
