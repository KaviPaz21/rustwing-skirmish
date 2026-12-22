// Gathers the static site for GitHub Pages into the folder "site".
const fs = require('fs'), path = require('path'), out = path.join(__dirname, 'site');
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(__dirname, 'public'), out, { recursive: true }); fs.cpSync(path.join(__dirname, 'shared'), out, { recursive: true });
fs.writeFileSync(path.join(out, '.nojekyll'), ''); console.log('Built', out);
