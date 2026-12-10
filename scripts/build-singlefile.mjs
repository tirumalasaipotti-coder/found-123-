import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('client/dist');
const outFile = path.resolve('findback-ai.html');

let html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');

// Inline CSS
html = html.replace(
  /<link\s+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
  (_match, href) => {
    const cssPath = path.join(distDir, href.replace(/^\//, ''));
    const css = fs.readFileSync(cssPath, 'utf8');
    return `<style>\n${css}\n</style>`;
  }
);

// Inline JS bundle (move to end of body as classic/module inline script)
html = html.replace(
  /<script\s+type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g,
  (_match, src) => {
    const jsPath = path.join(distDir, src.replace(/^\//, ''));
    const js = fs.readFileSync(jsPath, 'utf8');
    return `<script type="module">\n${js}\n</script>`;
  }
);

fs.writeFileSync(outFile, html, 'utf8');
const sizeKb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`Generated single-file bundle: ${outFile} (${sizeKb} KB)`);
