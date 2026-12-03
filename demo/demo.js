const form = document.querySelector('#registration');
const dialog = document.querySelector('#picker-dialog');
const frame = document.querySelector('#picker-frame');
let attachment = null;
let submissions = 0;
const error = document.querySelector('#form-error');
const hidePicker = () => { dialog.hidden = true; frame.removeAttribute('src'); };
document.querySelector('#add-file').addEventListener('click', () => {
  frame.src = '/picker';
  dialog.hidden = false;
  document.querySelector('#cancel-picker').focus();
});
document.querySelector('#cancel-picker').addEventListener('click', hidePicker);
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !dialog.hidden) hidePicker(); });
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow || event.data?.type !== 'demo-pdf') return;
  attachment = { name: String(event.data.name), size: Number(event.data.size) };
  document.querySelector('#filename').textContent = attachment.name;
  document.querySelector('#attachment').hidden = false;
  document.querySelector('#add-file').hidden = true;
  const progress = document.querySelector('#upload-progress');
  progress.hidden = false;
  setTimeout(() => { progress.hidden = true; hidePicker(); }, 600);
});
const clearAttachment = () => {
  attachment = null;
  document.querySelector('#filename').textContent = '';
  document.querySelector('#attachment').hidden = true;
  document.querySelector('#add-file').hidden = false;
};
document.querySelector('#remove-file').addEventListener('click', clearAttachment);
form.addEventListener('reset', () => { clearAttachment(); error.hidden = true; });
form.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity() || !attachment || !dialog.hidden) {
    error.textContent = 'Complete all required answers and attach your combined PDF.';
    error.hidden = false;
    return;
  }
  if (submissions) return;
  submissions++;
  const card = document.createElement('section');
  card.className = 'card intro';
  card.innerHTML = '<p class="success-badge">PRACTICE COMPLETE</p><h1>Your response has been recorded.</h1><p>This was a local rehearsal. No real registration was submitted.</p><p>Six text fields, undertaking, and one PDF attachment passed validation.</p><p id="demo-count">Demo submissions: 1</p><p>Your answers and PDF were not sent to a server or saved by this page.</p><button class="primary" type="button" id="again">Try again</button>';
  form.replaceWith(card);
  document.querySelector('#again').addEventListener('click', () => location.reload());
  window.scrollTo(0, 0);
});
