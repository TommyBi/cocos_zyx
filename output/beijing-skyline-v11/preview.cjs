const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),dir='/Users/liuyang/Documents/private/cocos_zyx/docs/art-sources/utopia-beijing-20261209/v11';
http.createServer((req,res)=>{
 let u=new URL(req.url,'http://127.0.0.1'),name=u.pathname==='/'?'/index.html':u.pathname;
 let p=path.resolve(dir,'.'+name);if(!p.startsWith(dir+'/')||!/^\/(?:index\.html|skyline(?:-before)?\.png|phone\.png|hutong-to-guomao\.png|production\/(?:runtime\/layers\/[a-z0-9-]+\.png|progression\/(?:index\.html|manifest\.js|player\.js)))$/.test(name)||!fs.existsSync(p)){res.writeHead(404);return res.end()}
 res.setHeader('Content-Type',({'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.png':'image/png'})[path.extname(p)]);res.setHeader('Cache-Control','no-store');fs.createReadStream(p).pipe(res)
}).listen(7665,'127.0.0.1',()=>console.log('Ready'));
