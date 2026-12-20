import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
writeFileSync('Course.html', `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Warehouse hazmat training</title>
<style>
body{font-family:system-ui,sans-serif;background:#f3f7f6;color:#153738;margin:1rem}
main{border-top:4px solid #16665f}
h1{font-size:1.8em;line-height:1.2}
${read('shared/reading.css')}
</style>
</head>
<body>
<a class="skip" href="#app">Skip to main content</a>
${read('shared/reading.html')}
<main id="app" tabindex="-1">
<h1>Warehouse hazmat training</h1>
<p>The 49 CFR course is being rebuilt. Training is currently unavailable.</p>
</main>
<script>${read('shared/reading.js')}</script>
</body>
</html>
`);
