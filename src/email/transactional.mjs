// First-party transactional email, with identical instructions in text and HTML.
// No external images, scripts, tracking pixels or caller-supplied HTML.
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function transactionalMessage({to,subject,heading,paragraphs,action,closing=[]}){
 const label='Nine Diamonds';
 if(action){
  const url=new URL(action.url);
  if(url.protocol!=='https:'||url.username||url.password)throw new TypeError('Invalid email action URL');
 }
 const plainAction=action?[action.label+':\n'+action.url]:[];
 const text=[label,heading,...paragraphs,...plainAction,...closing].join('\n\n');
 const paragraph=value=>'<p style="margin:0 0 16px;line-height:1.6">'+escape(value)+'</p>';
 const button=action?'<p style="margin:24px 0"><a style="display:inline-block;background:#ffb337;color:#142c46;font-weight:bold;text-decoration:none;padding:14px 22px;border-radius:6px" href="'+escape(action.url)+'">'+escape(action.label)+'</a></p><p style="margin:0 0 16px;font-size:14px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word">If the button does not work, open this link:<br><a style="color:#174d80" href="'+escape(action.url)+'">'+escape(action.url)+'</a></p>':'';
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+escape(heading)+'</title></head><body style="margin:0;background:#f5f7fa;color:#142c46;font:16px Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border:1px solid #d6dee7;border-radius:8px"><tr><td style="background:#142c46;color:#fff;padding:20px 24px;font-size:21px;font-weight:bold;border-bottom:4px solid #ffb337">'+label+'</td></tr><tr><td style="padding:28px 24px"><h1 style="font-size:24px;margin:0 0 20px;line-height:1.3">'+escape(heading)+'</h1>'+paragraphs.map(paragraph).join('')+button+closing.map(paragraph).join('')+'</td></tr></table></td></tr></table></body></html>';
 return {to,subject:label+': '+subject,text,html};
}
