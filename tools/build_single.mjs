import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const MIME_TYPES = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.json': 'application/json',
  '.css': 'text/css',
  '.js': 'text/javascript',
};

function parseArgs(argv) {
  const opts = {
    dist: 'dist',
    out: path.join('dist-single', '羊气冲天.html'),
    check: false,
  };
  for (let idx = 0; idx < argv.length; idx++) {
    const arg = argv[idx];
    if (arg === '--check') {
      opts.check = true;
    } else if (arg === '--dist') {
      opts.dist = argv[++idx];
    } else if (arg.startsWith('--dist=')) {
      opts.dist = arg.slice('--dist='.length);
    } else if (arg === '--out') {
      opts.out = argv[++idx];
    } else if (arg.startsWith('--out=')) {
      opts.out = arg.slice('--out='.length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

function escapeStyleContent(css) {
  return css.replace(/<\/style/gi, (match) => '<\\/' + match.slice(2));
}

function escapeScriptContent(js) {
  return js
    .replace(/<\/script/gi, (match) => '<\\/' + match.slice(2))
    .replace(/<!--/g, () => '<\\!--');
}

function resolveRelativeAsset(distDir, baseDir, rawUrl) {
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('http:') ||
    trimmed.startsWith('https:') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('blob:')
  ) {
    return null;
  }
  const cleanPath = trimmed.split(/[?#]/)[0];
  const candidate = path.resolve(baseDir, cleanPath);
  const relToDist = path.relative(distDir, candidate);
  if (!relToDist.startsWith('..') && !path.isAbsolute(relToDist) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }
  return null;
}

function inlineCssUrls(cssText, cssFilePath, distDir) {
  const cssDir = path.dirname(cssFilePath);
  return cssText.replace(/url\(\s*(?:(['"])([^'"]+)\1|([^)\s'"]+))\s*\)/gi, (fullMatch, _quote, quotedUrl, bareUrl) => {
    const rawUrl = quotedUrl ?? bareUrl ?? '';
    const trimmed = rawUrl.trim();
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('http:') ||
      trimmed.startsWith('https:') ||
      trimmed.startsWith('//') ||
      trimmed.startsWith('#') ||
      trimmed.startsWith('blob:')
    ) {
      return fullMatch;
    }
    const resolved = resolveRelativeAsset(distDir, cssDir, trimmed);
    if (!resolved) {
      console.warn(`[warn] CSS url() not found in dist, keeping as-is: ${trimmed}`);
      return fullMatch;
    }
    const buf = fs.readFileSync(resolved);
    const mime = getMimeType(resolved);
    return `url("data:${mime};base64,${buf.toString('base64')}")`;
  });
}

function writeChunk(stream, chunk) {
  return new Promise((resolve, reject) => {
    if (stream.write(chunk)) {
      resolve();
    } else {
      const onDrain = () => {
        cleanup();
        resolve();
      };
      const onError = (err) => {
        cleanup();
        reject(err);
      };
      const cleanup = () => {
        stream.off('drain', onDrain);
        stream.off('error', onError);
      };
      stream.once('drain', onDrain);
      stream.once('error', onError);
    }
  });
}

async function streamFileAsBase64(filePath, outStream) {
  const CHUNK_SIZE = 3 * 64 * 1024;
  const fh = await fsp.open(filePath, 'r');
  const buf = Buffer.allocUnsafe(CHUNK_SIZE);
  try {
    let carry = Buffer.alloc(0);
    while (true) {
      const { bytesRead } = await fh.read(buf, 0, CHUNK_SIZE, null);
      if (bytesRead === 0) break;
      const slice = carry.length > 0 ? Buffer.concat([carry, buf.subarray(0, bytesRead)]) : buf.subarray(0, bytesRead);
      const rem = slice.length % 3;
      const encLen = slice.length - rem;
      if (encLen > 0) {
        await writeChunk(outStream, slice.subarray(0, encLen).toString('base64'));
      }
      carry = rem > 0 ? Buffer.from(slice.subarray(encLen)) : Buffer.alloc(0);
    }
    if (carry.length > 0) {
      await writeChunk(outStream, carry.toString('base64'));
    }
  } finally {
    await fh.close();
  }
}

async function buildSingle(distArg, outArg) {
  const distDir = path.resolve(distArg);
  const outPath = path.resolve(outArg);
  const indexPath = path.join(distDir, 'index.html');

  if (!fs.existsSync(indexPath)) {
    throw new Error(`Missing index.html: ${indexPath}`);
  }

  let html = await fsp.readFile(indexPath, 'utf8');

  // Remove modulepreload links
  html = html.replace(/<link\b[^>]*\brel\s*=\s*["']?modulepreload["']?[^>]*>\s*/gi, () => '');

  // 预加载只对网页版有用；首屏的标志和底纹直接写进来
  html = html.replace(/<link\b[^>]*\brel\s*=\s*["']?preload["']?[^>]*>\s*/gi, () => '');
  const dataUri = (url) => {
    const f = resolveRelativeAsset(distDir, distDir, url);
    return f ? `data:${getMimeType(f)};base64,${fs.readFileSync(f).toString('base64')}` : url;
  };
  html = html.replace(/(<img\b[^>]*\bsrc\s*=\s*")([^"]+)(")/gi, (_, a, u, b) => a + dataUri(u) + b);
  html = html.replace(/<style>([\s\S]*?)<\/style>/gi, (_, css) => '<style>' + css.replace(/url\(\s*["']?([^"')]+)["']?\s*\)/gi, (m, u) => (u.startsWith('data:') ? m : `url("${dataUri(u)}")`)) + '</style>');

  // Inline stylesheet <link> in place
  html = html.replace(/<link\b[^>]*\brel\s*=\s*["']?stylesheet["']?[^>]*>/gi, (tag) => {
    const hrefMatch = tag.match(/\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    if (!hrefMatch) return tag;
    const href = hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3];
    const cssPath = resolveRelativeAsset(distDir, distDir, href);
    if (!cssPath) {
      console.warn(`[warn] Stylesheet not found in dist, keeping tag: ${href}`);
      return tag;
    }
    const rawCss = fs.readFileSync(cssPath, 'utf8');
    const inlinedCss = escapeStyleContent(inlineCssUrls(rawCss, cssPath, distDir));
    return '<style>' + inlinedCss + '</style>';
  });

  // Extract main module script
  let mainScriptPath = null;
  html = html.replace(/<script\b([^>]*)>\s*<\/script>/gi, (tag, attrs) => {
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    if (!srcMatch) return tag;
    const src = srcMatch[1] ?? srcMatch[2] ?? srcMatch[3];
    const resolved = resolveRelativeAsset(distDir, distDir, src);
    if (!resolved) {
      throw new Error(`Main script not found in dist: ${src}`);
    }
    if (mainScriptPath) {
      throw new Error(`Multiple external scripts found: ${mainScriptPath} and ${resolved}`);
    }
    mainScriptPath = resolved;
    return '';
  });

  if (!mainScriptPath) {
    throw new Error('No external <script src="..."> found in dist/index.html');
  }

  // Validate HTML skeleton (excluding style/script bodies) for leftover external asset/data refs
  const skeletonForCheck = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, () => '<style></style>')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, () => '<script></script>');

  const badRefMatch = skeletonForCheck.match(/\b(?:src|href)\s*=\s*(?:"[^"]*\.\/(?:assets|data)\/[^"]*"|'[^']*\.\/(?:assets|data)\/[^']*'|[^\s>]*\.\/(?:assets|data)\/[^\s>]*)/i);
  if (badRefMatch) {
    console.error(`[error] External reference remains in HTML skeleton: ${badRefMatch[0]}`);
    process.exit(1);
  }

  const bodyCloseMatch = html.match(/<\/body\s*>/i);
  if (!bodyCloseMatch || bodyCloseMatch.index === undefined) {
    throw new Error('Missing </body> tag in dist/index.html');
  }

  const htmlBeforeBodyClose = html.slice(0, bodyCloseMatch.index);
  const htmlFromBodyClose = html.slice(bodyCloseMatch.index);

  // Collect dist/data/* files sorted by filename
  const dataDir = path.join(distDir, 'data');
  let dataFiles = [];
  if (fs.existsSync(dataDir) && fs.statSync(dataDir).isDirectory()) {
    const entries = await fsp.readdir(dataDir, { withFileTypes: true });
    dataFiles = entries
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  }

  await fsp.mkdir(path.dirname(outPath), { recursive: true });
  const outStream = fs.createWriteStream(outPath, { encoding: 'utf8' });

  try {
    await writeChunk(outStream, htmlBeforeBodyClose);

    for (const fileName of dataFiles) {
      const filePath = path.join(dataDir, fileName);
      await writeChunk(outStream, `<script>(window.__BAANG_FILES??={})[${JSON.stringify(fileName)}]="`);
      if (fileName.endsWith('.json')) await writeChunk(outStream, gzipSync(await fsp.readFile(filePath), { level: 9 }).toString('base64')); // JSON 先压一遍，读的时候自动解
      else await streamFileAsBase64(filePath, outStream);
      await writeChunk(outStream, '"</script>\n');
    }

    const rawJs = await fsp.readFile(mainScriptPath, 'utf8');
    const safeJs = escapeScriptContent(rawJs);
    await writeChunk(outStream, '<script type="module">');
    await writeChunk(outStream, safeJs);
    await writeChunk(outStream, '</script>\n');

    await writeChunk(outStream, htmlFromBodyClose);

    await new Promise((resolve, reject) => {
      outStream.once('finish', resolve);
      outStream.once('error', reject);
      outStream.end();
    });
  } catch (err) {
    outStream.destroy();
    throw err;
  }

  const stat = await fsp.stat(outPath);
  const sizeMB = (stat.size / (1024 * 1024)).toFixed(2);
  console.log(`Output: ${outPath}`);
  console.log(`Size: ${sizeMB} MB`);
  console.log(`Data files: ${dataFiles.length}`);

  return outPath;
}

async function runCheck(outPath) {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: [
      '--use-angle=d3d11',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--mute-audio',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const errors = [];
  const externalRequests = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();

    page.on('pageerror', (err) => {
      errors.push(`pageerror: ${err.message}`);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('file:') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        externalRequests.push(url);
      }
    });

    await page.goto(pathToFileURL(outPath).href, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.READY), null, { timeout: 60000 });
    await page.waitForTimeout(2000);

    const screenshotPath = path.resolve('logs', 'single.png');
    await fsp.mkdir(path.dirname(screenshotPath), { recursive: true });
    await page.screenshot({ path: screenshotPath });
  } finally {
    await browser.close();
  }

  console.log(`Errors: ${errors.length}`);
  console.log(`External requests: ${externalRequests.length}`);
  if (errors.length > 0) {
    for (const err of errors) console.error(`  ${err}`);
  }
  if (externalRequests.length > 0) {
    for (const url of externalRequests) console.error(`  external: ${url}`);
  }
  if (errors.length > 0 || externalRequests.length > 0) {
    process.exit(1);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const outPath = await buildSingle(opts.dist, opts.out);
  if (opts.check) {
    await runCheck(outPath);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
