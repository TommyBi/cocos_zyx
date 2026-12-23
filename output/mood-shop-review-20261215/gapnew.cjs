const path=require('path'),fs=require('fs'),Module=require('module')
function custom(file,transform){
 const target=path.resolve(file),m = new Module(target,module);m.filename=target;m.paths=Module._nodeModulePaths(path.dirname(target));require.cache[target]=m;
 m._compile(transform(fs.readFileSync(target,'utf8')),target)
}
custom('server/src/nightLevels.js',s=>s.replace('ribbon(1), turn + 14','ribbon(1), turn + (+process.env.VAR)').replace('add([LARGE, PETAL], turn - 12);','add([LARGE, PETAL], turn + (+process.env.VAR));'))
custom('scripts/simulate-night.cjs',s=>s)
