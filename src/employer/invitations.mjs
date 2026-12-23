import {newInvitation,sealPayload,INVITATION_TTL_SECONDS} from '../auth/invitation-crypto.mjs';
// Internal transaction helper. Caller must establish trusted tenant scope and verified payment.
// Never expose directly to an HTTP request. Caller owns commit/rollback.
export async function queueCourseInvitation(client,employerId,entitlementId,key){
 const result=await client.query(`SELECT e.id,r.learner_email,r.learner_first,r.course_key
 FROM course_entitlements e JOIN enrollment_requests r ON r.employer_id=e.employer_id AND r.id=e.request_id
 WHERE e.employer_id=$1 AND e.id=$2 AND e.revoked_at IS NULL AND e.claimed_account_id IS NULL FOR UPDATE OF e`,[employerId,entitlementId]);
 if(result.rowCount!==1)throw Error('Entitlement unavailable');
 const existing=await client.query("SELECT id FROM delivery_outbox WHERE employer_id=$1 AND entitlement_id=$2 AND kind='course_invitation'",[employerId,entitlementId]);
 if(existing.rowCount)return {id:existing.rows[0].id,queued:false};
 const {token,hash}=newInvitation(),r=result.rows[0];
 const payload=sealPayload({email:r.learner_email,first:r.learner_first,course:r.course_key,token},key,employerId+':'+entitlementId);
 await client.query("INSERT INTO course_access_tokens(employer_id,entitlement_id,token_hash,expires_at) VALUES ($1,$2,$3,now()+$4*interval '1 second')",[employerId,entitlementId,hash,INVITATION_TTL_SECONDS]);
 const queued=await client.query("INSERT INTO delivery_outbox(employer_id,entitlement_id,kind,encrypted_payload) VALUES ($1,$2,'course_invitation',$3) RETURNING id",[employerId,entitlementId,payload]);
 return {id:queued.rows[0].id,queued:true};
}
