#!/usr/bin/env node
/* Builds the web bundle that Capacitor copies into the iOS and Android apps.

   Output: .native-dist/ (capacitor.config.json `webDir`).

   Differences from the Cloudflare Pages bundle (build.sh -> .pages-dist/):
   - Supabase and Mermaid are vendored from node_modules instead of loaded
     from a CDN, so the app starts offline and ships no remotely loaded code.
   - sw.js and ads.txt are left out: the shell serves assets itself and shows
     no web ads.
   - Root-relative links to the pretty /privacy URL point at privacy.html.

   Run `npm install` first. */

import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.native-dist');

export const VENDOR_SCRIPTS = [
  {
    cdn: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
    from: 'node_modules/@supabase/supabase-js/dist/umd/supabase.js',
    to: 'vendor/supabase.js'
  },
  {
    cdn: 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js',
    from: 'node_modules/mermaid/dist/mermaid.min.js',
    to: 'vendor/mermaid.min.js'
  }
];

const COPY = ['index.html', 'privacy.html', 'manifest.json', 'css', 'js',
  'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'favicon.ico'];

/* Pure HTML rewrite, exported for tests. */
export function rewriteIndexHtml(html) {
  let out = html;
  for (const { cdn, to } of VENDOR_SCRIPTS) {
    const tag = `<script src="${cdn}"></script>`;
    if (!out.includes(tag)) throw new Error(`index.html no longer loads ${cdn}; update VENDOR_SCRIPTS`);
    out = out.replace(tag, `<script src="${to}"></script>`);
  }
  return out.replaceAll('href="/privacy"', 'href="privacy.html"');
}

export function rewritePrivacyHtml(html) {
  return html.replaceAll('href="/"', 'href="index.html"');
}

async function build() {
  for (const { from } of VENDOR_SCRIPTS) {
    if (!existsSync(join(ROOT, from))) {
      throw new Error(`Missing ${from}. Run \`npm install\` before building the native bundle.`);
    }
  }
  await rm(OUT, { recursive: true, force: true });
  await mkdir(join(OUT, 'vendor'), { recursive: true });
  for (const entry of COPY) await cp(join(ROOT, entry), join(OUT, entry), { recursive: true });
  for (const { from, to } of VENDOR_SCRIPTS) await cp(join(ROOT, from), join(OUT, to));

  const index = await readFile(join(ROOT, 'index.html'), 'utf8');
  await writeFile(join(OUT, 'index.html'), rewriteIndexHtml(index));
  const privacy = await readFile(join(ROOT, 'privacy.html'), 'utf8');
  await writeFile(join(OUT, 'privacy.html'), rewritePrivacyHtml(privacy));

  console.log(`Built Capacitor web assets in ${OUT}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  build().catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}
