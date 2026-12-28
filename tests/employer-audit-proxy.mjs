// Test-only TLS terminator for the real application, loopback only.
import {createServer} from 'node:https';
import {request} from 'node:http';
import {readFileSync} from 'node:fs';
if(process.env.EMPLOYER_AUDIT_ONLY!=='yes')throw Error('Audit only');
const cert=readFileSync('/tmp/employer-audit.crt'),key=readFileSync('/tmp/employer-audit.key');
createServer({cert,key},(req,res)=>{
 const upstream=request({hostname:'127.0.0.1',port:3000,path:req.url,method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
 upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});
 req.pipe(upstream);
}).listen(3443,'127.0.0.1',()=>console.log('Audit TLS proxy ready'));
