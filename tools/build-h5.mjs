import { readFile, readdir, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildH5 } from '../labs/catboat/build.mjs';

const output = new URL('../build/h5/', import.meta.url);
await buildH5(fileURLToPath(output));

// Previous releases generated four extra games. Keep unrelated user files.
for (const file of await readdir(output, { withFileTypes: true })) {
  const match = /^(garage|hook|stack|rescue)\.html$/.exec(file.name);
  if (!file.isFile() || !match) continue;
  const url = new URL(file.name, output);
  const html = await readFile(url, 'utf8');
  if (html.includes(`<main data-start="${match[1]}" id="app"`) && html.includes('超载危机'))
    await unlink(url);
}
