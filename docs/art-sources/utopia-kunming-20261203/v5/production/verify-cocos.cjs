// Verify the published Kunming catalog and source art against the real Cocos renderer.
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../../../../..');
const env = {
    ...process.env,
    FOOTPRINTS_CITY: 'kunming',
    FOOTPRINTS_NATIVE: '1',
    FOOTPRINTS_ORIGIN: process.env.FOOTPRINTS_ORIGIN || 'http://127.0.0.1:7486',
    FOOTPRINTS_SOURCE_DIR: path.join(__dirname, 'layers'),
    FOOTPRINTS_MASTER: path.join(__dirname, '../spring-city-v5.png'),
    QA_OUTPUT: path.resolve(process.env.QA_OUTPUT || path.join(root, 'output/kunming-v5-compositing')),
};
execFileSync('npm', ['run', 'verify:footprints-compositing'], { cwd: root, env, stdio: 'inherit' });
execFileSync(process.execPath, [path.join(__dirname, 'verify-motion.cjs')], { cwd: root, env, stdio: 'inherit' });
