import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const src = (pkg: string) => fileURLToPath(new URL(`../${pkg}/src/index.ts`, import.meta.url));

export default defineConfig(({ command }) => ({
  // Relative asset paths, so the desktop app can load the build from disk.
  base: './',
  plugins: [react(), ...(command === 'build' ? [contentSecurityPolicy()] : [])],
  resolve: {
    // The editor uses the other packages' sources directly; no build step needed.
    // Exact names, so '@kalketa/canvas' does not also catch '@kalketa/canvas/editor'.
    alias: [
      { find: /^@kalketa\/core$/, replacement: src('core') },
      { find: /^@kalketa\/i18n$/, replacement: src('i18n') },
      { find: /^@kalketa\/sheet$/, replacement: src('sheet') },
      { find: /^@kalketa\/import$/, replacement: src('import') },
      { find: /^@kalketa\/library$/, replacement: src('library') },
      { find: /^@kalketa\/library$/, replacement: src('library') },
      { find: /^@kalketa\/render$/, replacement: src('render') },
      { find: /^@kalketa\/canvas$/, replacement: src('canvas') },
      { find: /^@kalketa\/chart$/, replacement: src('chart') },
      { find: /^@kalketa\/chart-editor$/, replacement: src('chart-editor') },
      { find: /^@kalketa\/chart-editor\/logic$/, replacement: fileURLToPath(new URL('../chart-editor/src/logic/index.ts', import.meta.url)) },
      { find: /^@kalketa\/chart-editor\/chart-editor\.css$/, replacement: fileURLToPath(new URL('../chart-editor/src/chart-editor.css', import.meta.url)) },
      { find: /^@kalketa\/ai$/, replacement: src('ai') },
      { find: /^@kalketa\/canvas\/editor$/, replacement: fileURLToPath(new URL('../canvas/src/editor/index.ts', import.meta.url)) },
    ],
  },
  server: { port: 5173, strictPort: true, fs: { allow: ['../..'] } },
  // Maps of the built code stay beside the build, not in the program (desktop/package.json leaves them out):
  // a call stack of a hanging window (logs/hang.log) is read back to the sources with them.
  build: { sourcemap: 'hidden' },
}));

/** The built editor may load only its own files; images come as data: URIs; no plugins, forms or changed base. */
function contentSecurityPolicy(): Plugin {
  const policy = "default-src 'self'; img-src 'self' data: blob:; font-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self' about: data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";
  return {
    name: 'kalketa-csp',
    transformIndexHtml: (html) => html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`),
  };
}
