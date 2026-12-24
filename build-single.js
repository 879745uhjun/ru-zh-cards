const fs = require('fs');
const path = require('path');
const base = __dirname;
let html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');

// Keep the same asset order as the study page, including its responsive styles.
function readAsset(file) {
  return fs.readFileSync(path.join(base, file), 'utf8').replace(/url\((data\/fonts\/[^)]+)\)/g, (_, font) =>
    'url(data:font/woff2;base64,' + fs.readFileSync(path.join(base, font)).toString('base64') + ')');
}
html = html.replace(/<script data-home-redirect>[\s\S]*?<\/script>/, '')
  .replace(/<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/g, '')
  .replace('</title>', ' · 单文件版</title>')
  .replace('<body ', '<body data-offline-single ')
  .replace(/<link rel="stylesheet" href="([^"?]+)(?:\?[^"]*)?">/g, (_, file) => {
    return '<style>\n' + readAsset(file) + '\n</style>';
  })
  .replace(/<script src="([^"?]+)(?:\?[^"]*)?"><\/script>/g, (_, file) => {
    if (file === 'pwa.js' || file === 'check-update.js') return '';
    return '<script>\n' + readAsset(file).replace(/<\/script/gi, '<\\/script') + '\n</script>';
  });
fs.writeFileSync(path.join(base, 'single.html'), html, 'utf8');
console.log('single file', html.length);
