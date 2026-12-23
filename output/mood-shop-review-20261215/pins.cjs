const path=require('path'),fs=require('fs'),Module=require('module')
function custom(file,transform){
 const target=path.resolve(file),m = new Module(target,module);m.filename=target;m.paths=Module._nodeModulePaths(path.dirname(target));require.cache[target]=m;
 m._compile(transform(fs.readFileSync(target,'utf8')),target)
}
custom('server/src/nightLevels.js',s=>s.replace('!covers(s, q, v)','!covers(s,q,v,true)').replace('function covers(s, q, v)','function covers(s, q, v,generate)').replace('margin(s.edge, point) < 35','margin(s.edge, point) < (generate ? 46 : 35) || (generate && s.pins.some(p=>Math.hypot(point.x-p.x,point.y-p.y)<78))'))
custom('scripts/simulate-night.cjs',s=>s)
