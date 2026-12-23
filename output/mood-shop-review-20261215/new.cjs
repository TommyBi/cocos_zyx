const path=require('path'),fs=require('fs'),Module=require('module')
function custom(file,transform){
 const target=path.resolve(file),m = new Module(target,module);m.filename=target;m.paths=Module._nodeModulePaths(path.dirname(target));require.cache[target]=m;
 m._compile(transform(fs.readFileSync(target,'utf8')),target)
}
custom('server/src/nightLevels.js',s=>s.replace('add(pair(1, 3), turn + 10);','add(i>=2 ? [MEDIUM,TAG] : pair(1,3),turn + (i>=2?0:10));').replace('add(ribbon(1), turn + 14);','add(i>=2?ribbon(0):ribbon(1),turn+(i>=2?0:14));').replace('    at += 12;',`
    if(targets===4) {
      const a=layers[depth], b=layers[depth+4]
      b.turn=a.turn+60;
      const c=active[0];
      b.colors=[shuffle(extra?[active[1],active[2],active[3],active[3],active[1],active[2]]:[active[1],active[2],active[3],active[3],active[1],active[2]]),shuffle([c,c,extra?active[3]:y])];
      const count=+process.env.FRONT;
      const full=[...front, x,x,x,y,y,...(extra?[y]:[])];
      if(count>=0) a.colors=[shuffle([...full.slice(0,front.length-count),...full.slice(front.length,6+count)]),shuffle([...front.slice(front.length-count),...full.slice(6+count)])];
    }
    at += 12;`))
custom('scripts/simulate-night.cjs',s=>s.replace('adPicks.push(picks);',process.env.TRACE?'console.log(plan.level,picks,state.shown,p.holes,p.boxes,p.pins.map((r,i)=>[plates[i].depth,...r.filter(c=>c>=0)]).filter(r=>r.length>1).map(r=>r.join(",")).join(" "));adPicks.push(picks);':'$&'))
