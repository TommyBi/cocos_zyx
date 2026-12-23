const path=require('path'),fs=require('fs'),Module=require('module')
function custom(file,transform){
 const target=path.resolve(file),m = new Module(target,module);m.filename=target;m.paths=Module._nodeModulePaths(path.dirname(target));require.cache[target]=m;
 m._compile(transform(fs.readFileSync(target,'utf8')),target)
}
custom('server/src/nightLevels.js',s=>s.replace('add(pair(1, 3), turn + 10);',process.env.VAR?'add(i >= 2 ? '+process.env.VAR+' : pair(1, 3), turn + (i>=2 ? 0 : 10));':'$&').replace('    if (!extra) rest.push(y);',process.env.DEAL||'$&'))
custom('scripts/simulate-night.cjs',s=>s.replace('adPicks.push(picks);',process.env.TRACE?'console.log(plan.level,picks,state.shown,p.holes,p.boxes,p.pins.map((r,i)=>[plates[i].depth,...r.filter(c=>c>=0)]).filter(r=>r.length>1).map(r=>r.join(",")).join(" "));adPicks.push(picks);':'$&'))
