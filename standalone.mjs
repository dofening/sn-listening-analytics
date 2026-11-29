import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, 'web');
const destination = process.argv[2];
if (!destination) throw new Error('请指定单文件 HTML 的输出位置');
let html = await fs.readFile(path.join(web, 'index.html'), 'utf8');
const scripts = [];
for (const tag of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/gi)) {
  const js = await fs.readFile(path.join(web, tag[1]), 'utf8');
  scripts.push('<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '\n</script>');
  html = html.replace(tag[0], '');
}
for (const tag of html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/gi)) {
  const css = await fs.readFile(path.join(web, tag[1]), 'utf8');
  html = html.replace(tag[0], () => '<style>\n' + css + '\n</style>');
}
const icon = 'data:image/png;base64,' + (await fs.readFile(path.join(web, 'icon.png'))).toString('base64');
html = html.replace(/((?:src|href)=")icon\.png"/g, (_, prefix) => prefix + icon + '"');
html = html.replace(/<\/body>/i, () => scripts.join('\n') + '\n</body>');
const notices = await Promise.all(['pako-LICENSE.txt','pako-zlib-NOTICE.txt'].map(n => fs.readFile(path.join(web,'vendor',n),'utf8')));
html = html.replace(/<\/html>/i, () => '<!-- Bundled pako notices\n' + notices.join('\n').replace(/--/g, '—') + '\n-->\n</html>');
html = html.replace(/<meta charset="utf-8">/i, tag => tag + '\n  <meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data:; frame-src \'self\' about:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'">');
await fs.mkdir(path.dirname(path.resolve(destination)), { recursive: true });
await fs.writeFile(destination, html);
