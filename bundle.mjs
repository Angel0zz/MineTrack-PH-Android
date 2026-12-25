import { build } from 'esbuild'
import { mkdirSync, copyFileSync } from 'node:fs'
mkdirSync('build/assets', { recursive: true })
await build({
  entryPoints: ['src/app.tsx'],
  outfile: 'build/assets/app.js',
  bundle: true,
  jsx: 'automatic',
  minify: true,
  target: 'chrome100',
  legalComments: 'eof',
  define: { 'process.env.NODE_ENV': '"production"' },
})
for (const file of ['index.html', 'app.css']) copyFileSync('src/' + file, 'build/assets/' + file)
