const fs=require('node:fs'),assert=require('node:assert/strict');
const {revision,previous}=require('./revision.json'),runtime=require('./production-readback.json'),stage=require('./staging-accepted.json'),snapshot=require('./source-verified.json');
for(const env of ['production','staging']){
 const record=require('./'+env+'-release-record.json');
 assert.ok(record.runtimeUnchanged && !record.wechatArtifactChanged && record.cityContentPersistent && !record.requiresClientUpdate);
 assert.equal(record.cityContentRevision,revision);assert.equal(record.previousCityContentRevision,previous);assert.equal(record.cityContentSourceTreeSha256,snapshot.treeSha256);assert.equal(record.image,stage.image);assert.equal(record.cityArtFilesVerified,50);assert.deepEqual(record.cityIds,runtime.cities);
}
assert.equal(runtime.cities.length,8);assert.equal(runtime.cdnVerified,50);assert.equal(runtime.publicRevision,revision);assert.equal(stage.revision,revision);assert.deepEqual(runtime.video,stage.publicEndpoint.video);
assert.ok(require('./final-public-check.json').every(v=>v.revision===revision&&v.health===200&&v.anonymous===401));console.log('Both environments and the frozen release match.',revision);
