const assert=require('node:assert/strict'),{randomUUID}=require('node:crypto'),{once}=require('node:events'),{setTimeout:wait}=require('node:timers/promises');
(async()=>{
 process.chdir('/tmp');
 const app=await require('/app/src/index').start(process.env.DB_PATH);
 const server=app.listen(0,'127.0.0.1'); await once(server,'listening');
 try{
 let token;
 const req=async (route,body)=>{
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/v1/cocos-zyx/'+route,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Client-Version':'2026.12.17.02','X-Daily-Tasks':'2',...(token?{Authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)});
  const value=await res.json();assert.equal(res.status,200,route+' '+(value.errorCode||''));return value.data;
 };
 const login=await req('players/bootstrap',{deviceId:'isolated_'+randomUUID().replace(/-/g,''),clientVersion:'2026.12.17.02',securityProtocol:1});
 token=login.token;assert.ok(token);
 const first=await req('tasks'), balance=first.profile.moodBeanBalance;
 assert.equal(first.daily.length,6);
 const results=[];
 for(const [level,total,layers] of [[1,9,2],[2,18,3]]){
  const res=await req('night/start',{});assert.deepEqual([res.level,res.total,res.layerCount,res.layers.length,!!res.preview],[level,total,layers,layers,false]);
  const pins=res.layers.flatMap(layer=>layer.colors);
  let version=0,win;
  await wait(1050);
  for(const [plate,row] of pins.entries()){
   for(let pin=0;pin<row.length;pin++){
    await wait(170+(version%3)*24);
    const step={roundId:res.roundId,version,action:{type:'pick',plate,pin}};
    win=await req('night/step',step);assert.equal(win.version,++version);
    assert.ok(!win.failed);
    if(version===total) {const again=await req('night/step',step);assert.equal(again.beans,win.beans);}
   }
  }
  assert.equal(version,total);assert.equal(win.beans,2);
  const snapshot=await req('tasks');assert.equal(snapshot.profile.moodBeanBalance,balance+2*level);
  assert.equal(snapshot.daily.find(t=>t.kind==='night').progress,level);
  results.push({level,layers,total,beans:win.beans,duplicateSafe:true,ads:0});
 }
 const third=await req('night/start',{});assert.equal(third.level,3);assert.ok(third.preview);
 console.log(JSON.stringify({passed:true,isolated:true,results,thirdLevelPreview:true}));
 }finally{server.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
