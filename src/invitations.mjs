import {transactionalMessage} from './email/transactional.mjs';
import {resendSender} from './email/resend.mjs';
// Fixed invitation content and destination. Never accept an arbitrary message or URL.
export function invitations(catalog,env=process.env,send=fetch){
 const {RESEND_API_KEY,INVITE_FROM,INVITE_CODE,PUBLIC_ORIGIN}=env
 const enabled=Boolean(env.EMPLOYER_BACKEND_ENABLED!=='true'&&env.STUDENT_BACKEND_ENABLED!=='true'&&RESEND_API_KEY&&INVITE_FROM&&INVITE_CODE?.length>=32&&/^https:\/\/[a-z0-9.-]+$/i.test(PUBLIC_ORIGIN))
 let windowStart=0,count=0
 return async function handle(req,res){
  const finish=(code,body={})=>{
   res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
   res.end(JSON.stringify(body))
  }
  if(req.method==='GET')return finish(200,{enabled})
  if(req.method!=='POST')return finish(405)
  if(!enabled)return finish(503)
  if(req.headers.origin!==PUBLIC_ORIGIN||req.headers.authorization!=='Bearer '+INVITE_CODE)return finish(403)
  if(req.headers['content-type']!=='application/json')return finish(415)
  let input
  try{
   let body=''
   for await(const chunk of req){
    body+=chunk
    if(body.length>1024)return finish(413)
   }
   input=JSON.parse(body)
  }catch{return finish(400)}
  const course=catalog.find(c=>c.id===input?.course)
  const email=input?.email
  if(!course||typeof email!=='string'||email.length>254||!/^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email))return finish(400)
  if(Date.now()-windowStart>60000){windowStart=Date.now();count=0}
  if(++count>20)return finish(429)
  const action=course.id==='ground'?'Start the available course preview':'This course is planned. View its details'
  try{
   await resendSender({apiKey:RESEND_API_KEY,from:INVITE_FROM,replyTo:env.CONTACT_EMAIL,send})(transactionalMessage({
    to:email,subject:'Training assignment: '+course.name,heading:'Training assignment',
    paragraphs:['You have been assigned '+course.name+'.'],
    action:{label:action,url:PUBLIC_ORIGIN+'/#'+course.id},
    closing:['Progress stays in the browser you use to study. This is a preview invitation, not paid course access.']
   }))
   return finish(202)
  }catch{return finish(502)}
 }
}
