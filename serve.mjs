import { createServer } from 'node:http';
import { renderPage } from './labs/catboat/build.mjs';

const port = Number(process.env.PORT || 4176);
const host = process.env.HOST || '127.0.0.1';

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost');
    if (pathname !== '/' && pathname !== '/index.html') return response.writeHead(404).end();
    const page = await renderPage();
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    response.end(page);
  } catch (error) {
    console.error(error);
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('猫船页面构建失败');
  }
}).listen(port, host, () => console.log(`超载危机 · 猫船要翻了 · http://${host}:${port}/`));
