// Bundles everything into one self-contained page: ../sprint-lab.html
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const shared = { bundle: true, minify: true, write: false, logLevel: 'warning', absWorkingDir: at('') };
const [js, css] = await Promise.all([
  build({ ...shared, entryPoints: [at('src/main.js')], format: 'iife', target: 'es2022', loader: { '.bin': 'binary' }, legalComments: 'inline' }),
  build({ ...shared, entryPoints: [at('src/styles.css')], loader: { '.woff2': 'dataurl' } }),
]);
const script = js.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync(at('src/index.html'), 'utf8')
  .replace('/*STYLES*/', () => css.outputFiles[0].text.trim())
  .replace('/*SCRIPT*/', () => script);
writeFileSync(at('../sprint-lab.html'), html);
console.log(`sprint-lab.html ${(html.length / 1048576).toFixed(2)} MB`);
