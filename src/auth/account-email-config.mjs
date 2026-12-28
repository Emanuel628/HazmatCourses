// A queue is not a deliverable email service without the matching worker configuration.
export function accountEmailDeliveryConfigured(env=process.env){
 return /^[a-f0-9]{64}$/i.test(env.ACCOUNT_EMAIL_KEY||'')&&
  typeof env.RESEND_API_KEY==='string'&&Boolean(env.RESEND_API_KEY.trim())&&
  typeof env.ACCOUNT_EMAIL_FROM==='string'&&Boolean(env.ACCOUNT_EMAIL_FROM.trim());
}
