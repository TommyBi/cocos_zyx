/** Build deterministic, content-addressed game assets from approved city source slices. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '../server/src/footprints-art');
const [city = 'chongqing', sourceDir] = process.argv.slice(2);
assert.match(city, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
assert.ok(city === 'chongqing' || sourceDir, 'Specify the lossless source directory for this city');
const source = sourceDir ? path.resolve(sourceDir) : path.join(root, 'chongqing-static-v2');
const output = path.join(root, 'v4', city);
const { title, canvas, bases, unlocks, windowCrop } = require(path.join(source, 'manifest.json'));
const window = windowCrop || (city === 'chongqing'
  ? { x: 515, y: 655, width: 1350, height: 865, pixelWidth: 440, pixelHeight: 282 }
  : null);
assert.ok(window && ['x', 'y', 'width', 'height', 'pixelWidth', 'pixelHeight'].every(key =>
  Number.isInteger(window[key]) && window[key] >= (key === 'x' || key === 'y' ? 0 : 1))
  && window.x + window.width <= canvas.width && window.y + window.height <= canvas.height,
'Source manifest must define a windowCrop inside the city canvas');
const files = {};
fs.mkdirSync(output, { recursive: true });

function save(name, extension, bytes) {
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const file = `${name}.${sha256.slice(0, 16)}.${extension}`;
  fs.writeFileSync(path.join(output, file), bytes);
  files[file] = { sha256, bytes: bytes.length };
  return file;
}

function render(inputs, filters, format, quality) {
  const args = ['-hide_banner', '-loglevel', 'error'];
  inputs.forEach(file => args.push('-i', path.join(source, file)));
  if (filters) args.push('-filter_complex', filters);
  if (quality) args.push('-q:v', String(quality));
  return execFileSync('ffmpeg', [...args, '-frames:v', '1', '-c:v', format, '-f', 'image2pipe', '-'], { maxBuffer: 16 * 1024 * 1024 });
}

const stack = '[0:v][1:v]vstack';
const baseInputs = bases.map(slice => slice.file);
const preview = save('window', 'jpg', render(baseInputs, `${stack},crop=${window.width}:${window.height}:${window.x}:${window.y},scale=${window.pixelWidth}:${window.pixelHeight}:flags=lanczos`, 'mjpeg', 3));
const blur = save('glass', 'jpg', render(baseInputs, `${stack},scale=150:266:flags=area,gblur=sigma=3`, 'mjpeg', 4));

// The foreground uses one feather profile across both ends of the full scene.
const rimHeight = 124;
function feather(top) {
  const y = `(Y+${top})`;
  const t = `clip(min(${y},${canvas.height - 1}-${y})/${rimHeight - 1},0,1)`;
  return `format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*(${t})*(${t})*(3-2*(${t}))',format=rgba`;
}

const elements = unlocks.map((offer, order) => {
  const { layer } = offer;
  const crossesRim = layer.y < rimHeight || layer.y + layer.height > canvas.height - rimHeight;
  const bytes = crossesRim ? render([layer.file], feather(layer.y), 'png') : fs.readFileSync(path.join(source, layer.file));
  const file = save(offer.id, 'png', bytes);
  const x = Math.max(layer.x, window.x);
  const y = Math.max(layer.y, window.y);
  const right = Math.min(layer.x + layer.width, window.x + window.width);
  const bottom = Math.min(layer.y + layer.height, window.y + window.height);
  let glimpse;
  if (x < right && y < bottom) {
    const sx = window.pixelWidth / window.width;
    const sy = window.pixelHeight / window.height;
    // Resample on the same pixel grid as the opaque window, keeping Lanczos support around the crop.
    const margin = 3;
    const left = Math.max(0, Math.floor((x - window.x) * sx) - margin);
    const top = Math.max(0, Math.floor((y - window.y) * sy) - margin);
    const width = Math.min(window.pixelWidth, Math.ceil((right - window.x) * sx) + margin) - left;
    const height = Math.min(window.pixelHeight, Math.ceil((bottom - window.y) * sy) + margin) - top;
    const filters = [
      `format=rgba,crop=${right - x}:${bottom - y}:${x - layer.x}:${y - layer.y}`,
      `pad=${window.width}:${window.height}:${x - window.x}:${y - window.y}:color=0x00000000`,
      'format=gbrap16le,premultiply=inplace=1:planes=7',
      `scale=${window.pixelWidth}:${window.pixelHeight}:flags=lanczos`,
      'unpremultiply=inplace=1:planes=7,format=rgba',
      `crop=${width}:${height}:${left}:${top}`,
    ].join(',');
    glimpse = { file: save('window-' + offer.id, 'png', render([layer.file], filters, 'png')),
      x: left, y: top, width, height };
  }
  return { ...offer, layer: { ...layer, file }, paintOrder: offer.paintOrder ?? order, ...(glimpse ? { glimpse } : {}) };
});

// Keep color detail in roof tiles and shop windows while reducing the opaque JPEG payload.
const baseJpegQuality = 4;
const baseSlices = bases.flatMap((slice, i) => {
  const top = i === 0;
  const y = top ? rimHeight : 0;
  const crop = `crop=${slice.width}:${slice.height - rimHeight}:0:${y},format=yuvj444p`;
  const rimY = top ? 0 : slice.height - rimHeight;
  const rim = `crop=${slice.width}:${rimHeight}:0:${rimY},${feather(slice.y + rimY)},scale=iw/2:ih/2:flags=lanczos`;
  return [
    { ...slice, y: slice.y + y, height: slice.height - rimHeight,
      file: save('base-' + (i + 1), 'jpg', render([slice.file], crop, 'mjpeg', baseJpegQuality)) },
    { ...slice, y: slice.y + rimY, height: rimHeight,
      file: save(top ? 'rim-top' : 'rim-bottom', 'png', render([slice.file], rim, 'png')) },
  ];
});
const { x, y, width, height } = window;
const manifest = { version: 1, title, canvas, window: { width: window.pixelWidth, height: window.pixelHeight, file: preview,
  sourceCrop: { x, y, width, height } }, blur,
  bases: baseSlices, elements, files };
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`${city}: ${Object.keys(files).length} files, ${Object.values(files).reduce((sum, file) => sum + file.bytes, 0)} bytes`);
