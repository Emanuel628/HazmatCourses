// Planning dates, not expiry/certification determinations. All calendar
// arithmetic uses UTC and PostgreSQL date semantics (including leap days).
// The existing evidence model does not establish the employer's last
// complete regulatory training, a prior air expiry month, or maritime policy.
export const renewalTodaySql="(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date";
export const renewalPlanningJoin=`CROSS JOIN LATERAL (
 SELECT CASE WHEN r.course_key='ground' AND t.completed_at IS NOT NULL
  THEN (((t.completed_at AT TIME ZONE 'UTC')::date + interval '3 years')::date)
  ELSE NULL END AS due_on, ${renewalTodaySql} AS as_of
) plan
CROSS JOIN LATERAL (
 SELECT CASE WHEN t.completed_at IS NULL OR r.course_key NOT IN ('ground','air','sea') THEN NULL
  WHEN plan.due_on IS NULL THEN 'review'
  WHEN plan.due_on<plan.as_of THEN 'past'
  WHEN plan.due_on=plan.as_of THEN 'today'
  ELSE 'future' END AS state,
  plan.due_on-plan.as_of AS days_remaining
) renewal`;

export function isCalendarDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return false;
 const parsed=new Date(value+'T00:00:00Z');
 return Number.isFinite(parsed.valueOf())&&parsed.toISOString().slice(0,10)===value;
}
