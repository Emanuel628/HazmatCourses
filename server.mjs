import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const course = readFileSync(new URL('./Course.html', import.meta.url));
const port = Number(process.env.PORT || 3000);

createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (!['GET', 'HEAD'].includes(req.method)) {
    return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  }
  if (path === '/health') return res.writeHead(200).end('ok');
  if (path !== '/' && path !== '/Course.html') {
    return res.writeHead(404).end('Not found');
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': course.length,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(course);
}).listen(port, '0.0.0.0', () => console.log('Course listening on port ' + port));
