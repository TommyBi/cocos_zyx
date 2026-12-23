const fs=require('node:fs'),assert=require('node:assert/strict'),sha=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const receipt=require('./art-library-receipt.json'),old=require('./library-catalog-before.json'),zip=require('./archive-verified.json'),path=require('node:path'),catalog=fs.readFileSync(path.join(__dirname,'../../../city/catalogs',path.basename(receipt.catalogKey)));
assert.equal(sha(catalog),receipt.catalogSha256);const next=JSON.parse(catalog);
const keep=c=>c.cityId!=='beijing',b=next.cities.find(c=>!keep(c));assert.deepEqual(old.cities.filter(keep),next.cities.filter(keep));assert.equal(b.stage,'production');assert.equal(b.archiveSha256,zip.archiveSha256);
const list=require('./packed.json');assert.deepEqual([...receipt.verified].sort(),[...Object.keys(list.files).map(f=>'cocos-zyx/city/beijing/20261210-r02/'+f),b.manifestKey,receipt.catalogKey].sort());
console.log(b.revision,b.archiveSha256,receipt.verified.length,'OSS objects checked');
