// Shared icon-only password visibility control for student and employer accounts.
export function passwordToggle(inputId,label='password',id=''){
 return `<button type="button"${id?` id="${id}"`:''} class="password-toggle" data-password="${inputId}" data-password-label="${label}" aria-controls="${inputId}" aria-label="Show ${label}" aria-pressed="false"><svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/><path class="password-toggle-slash" d="M3 3l18 18"/></svg></button>`;
}
