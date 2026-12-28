export function buildAccountPages(icon){
const eye=icon('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z');
const field=(id,label,type='text',auto='off',extra='')=>`<div class="account-field"><label for="${id}">${label}</label><input id="${id}" type="${type}" autocomplete="${auto}" required ${extra}></div>`;
const password=(id,label,register=false)=>`<div class="account-field"><label for="${id}">${label}</label><div class="password-field"><input id="${id}" type="password" autocomplete="${register?'new-password':'current-password'}" required ${register?'minlength="15" maxlength="128" aria-describedby="'+id+'-hint"':''}><button type="button" data-password="${id}" aria-label="Show password" aria-pressed="false">${eye}</button></div><div class="password-feedback" id="${id}-hint" data-password-feedback="${id}"${id.endsWith('-login-pw')?' hidden':''}>${id.endsWith('-confirm-pw')?'<small data-password-match aria-live="polite"></small>':'<div class="password-strength"><small>Password strength: <strong data-strength-label>Not entered</strong></small><meter min="0" max="5" value="0" aria-label="Estimated password strength"></meter></div>'+ (register?'<ul class="password-rules"><li data-rule="length">15–128 characters</li><li data-rule="upper">An uppercase letter</li><li data-rule="lower">A lowercase letter</li><li data-rule="number">A number</li><li data-rule="special">A special character</li></ul>':'')}</div></div>`;
const accountPages=['student','employer'].flatMap(role=>{
 const title=role==='student'?'Student':'Employer';
 const form=(body,button)=>`<form class="account-form" data-preview-form${button==='Sign in'?' novalidate data-demo-login="'+role+'"':''}>${body}<button class="action" type="submit">${button}</button><p role="status" class="form-status"></p></form>`;
 const shell=(heading,desc,body,links)=>`<section class="account-shell"><div class="account-panel"><h1>${heading}</h1><p>${desc}</p>${body}<div class="account-links">${links}</div></div></section>`;
 return [
 [role+'-login',title+' sign in',shell(title+' sign in','',form(field(role+'-login-id','Email','email','username').replace(/<\/div>$/,`<a class="field-help" href="#${role}-forgot-username">Forgot email?</a></div>`)+password(role+'-login-pw','Password').replace(/<\/div>$/,`<a class="field-help" href="#${role}-forgot-password">Forgot password?</a></div>`)+(role==='employer'?'<button type="button" class="field-help" data-employer-resend>Resend verification email</button>':''),'Sign in'),`<p>New here? <a href="#${role}-register">Create an account</a></p>`)],
 [role+'-register','Create '+role+' account',shell('Create your account','',form(field(role+'-first','First name','text','given-name')+field(role+'-last','Last name','text','family-name')+(role==='employer'?field(role+'-company','Company name','text','organization'):'')+field(role+'-email','Email address','email','email')+password(role+'-new-pw','Password',true)+password(role+'-confirm-pw','Confirm password',true),'Create account'),`<p>Already registered? <a href="#${role}-login">Sign in</a></p>`)],
 [role+'-forgot-password','Reset password',shell('Forgot your password?','Enter your account email to request a password reset link.',form(field(role+'-reset-id','Email address','email','email'),'Request reset link'),`<a href="#${role}-login">Back to sign in</a>`)],
 [role+'-forgot-username','Recover account',shell('Find your account','Enter your recovery email or contact support if you no longer have access.',form(field(role+'-recovery-email','Recovery email','email','email'),'Request account recovery'),`<a href="#contact">Contact support</a><a href="#${role}-login">Back to sign in</a>`)]
 ];
});
return accountPages;
}

export function accountChoice(icon,symbols){
return `<p class="account-choice-intro">Choose a student account to manage your own training, or an employer account to manage training for your team.</p>
 <div class="account-choice">
 <section class="account-option" aria-labelledby="student-choice-title">
 ${icon(symbols['student-dashboard'],42)}
 <h2 id="student-choice-title">Student</h2>
 <p>Take courses, track your progress and access your training records and certificates.</p>
 <a class="action" href="#student-register">Create student account</a>
 <p class="account-existing">Already registered? <a href="#student-login">Sign in</a></p>
 </section>
 <section class="account-option" aria-labelledby="employer-choice-title">
 ${icon(symbols.team,42)}
 <h2 id="employer-choice-title">Employer</h2>
 <p>Purchase and assign training, monitor employee progress and manage training records.</p>
 <a class="action" href="#employer-register">Create employer account</a>
 <p class="account-existing">Already registered? <a href="#employer-login">Sign in</a></p>
 </section>
 </div>`;
}
