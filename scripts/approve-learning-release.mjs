// Run only as the controlled migration/release administrator after authorized
// human signoff of the exact built curriculum. Never run with runtime credentials.
import {readFileSync} from 'node:fs';
import {Client} from 'pg';
import {prepareGroundRelease} from '../src/student/release.mjs';
import {prepareForkliftRelease} from '../src/student/forklift-release.mjs';
if(process.argv.length!==3||!process.env.RELEASE_DATABASE_URL)throw Error('Usage: RELEASE_DATABASE_URL=... node scripts/approve-learning-release.mjs approval.json');
const approval=JSON.parse(readFileSync(process.argv[2],'utf8'));
const curriculum=JSON.parse(readFileSync(new URL('../courses/ground/curriculum.json',import.meta.url),'utf8'));
const shell=readFileSync(new URL('../Course.html',import.meta.url),'utf8');
const revision=shell.match(/const courseRevision="([a-f0-9]{16})"/)?.[1];
const builtCurriculum=shell.match(/const curriculum=(.+);/)?.[1];
if(approval.course!=='forklift'&&(!builtCurriculum||JSON.stringify(JSON.parse(builtCurriculum))!==JSON.stringify(curriculum)||approval.revision!==revision))throw Error('Approval must match the built curriculum and revision');
const release=approval.course==='forklift'?prepareForkliftRelease(approval):prepareGroundRelease(curriculum,revision,approval);
if(approval.assessmentRevision!==release.assessmentRevision)throw Error('Approval must include exact assessment SHA-256');
const client=new Client({connectionString:process.env.RELEASE_DATABASE_URL,ssl:{rejectUnauthorized:true,...(process.env.DB_CA_CERT?{ca:process.env.DB_CA_CERT}:{})}});
await client.connect();
try{
 const {rows:[role]}=await client.query('SELECT current_user AS name');
 if(role.name==='hazmat_runtime')throw Error('Separate release administrator required');
 await client.query('INSERT INTO approved_learning_releases(course_key,curriculum_revision,assessment_revision,required_routes,questions,course_title,provider_name,provider_address,materials_reference,approval_reference) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10)',[release.course,release.revision,release.assessmentRevision,release.routes,JSON.stringify(release.questions),release.title,release.provider,release.providerAddress,release.materials,release.approvalReference]);
 console.log('Approved release registered:',release.course,release.revision,release.assessmentRevision);
}finally{await client.end();}
