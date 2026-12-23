const path=require('path'),fs=require('fs'),Module=require('module')
function custom(file,transform){
 const target=path.resolve(file),m = new Module(target,module);m.filename=target;m.paths=Module._nodeModulePaths(path.dirname(target));require.cache[target]=m;
 m._compile(transform(fs.readFileSync(target,'utf8')),target)
}
custom('server/src/nightPuzzle.js',s=>s.replace('this.holes.push(exports.EMPTY);',`{
  if(this.lastHole && !this.boxes.includes(exports.LOCKED)) {
   const colors=this.holes.filter(c=>c>=0);
   const most=colors.sort((a,b)=>colors.filter(c=>c===b).length-colors.filter(c=>c===a).length)[0];
   let moved=0;
   this.holes.forEach((c,i)=>{ if(c>=0 && (process.env.VAR==='group'? c===most:moved<+process.env.VAR)) {this.route(c,true); this.holes[i]=exports.EMPTY; moved++;} });
  }
  this.holes.push(exports.EMPTY);
}`))
custom('scripts/simulate-night.cjs',s=>s)
