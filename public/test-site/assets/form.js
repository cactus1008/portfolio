'use strict';

const mode = document.documentElement.dataset.mode;
const byId = id => document.getElementById(id);
const form = byId('parking');
const department = byId('department');
const date = byId('date');
const choices = [...form.querySelectorAll('input[name=spaces]')];
const availability = byId('availability');
const submit = byId('submit');
const problem = byId('problem');
const retry = byId('retry');
const previewUsed = new Map();
let remaining = null;
let checking;
let submitting = false;

function readForm() {
  const values = Object.fromEntries(new FormData(form));
  values.spaces = Number(values.spaces);
  values.name = values.name.trim();
  values.email = values.email.trim();
  values.company = values.company.trim() || null;
  return values;
}

function showError(field, message = '') {
  byId(field + '-error').textContent = message;
  const controls = field === 'spaces' ? choices : [byId(field)];
  for (const control of controls) {
    if (message) control.setAttribute('aria-invalid', 'true');
    else control.removeAttribute('aria-invalid');
  }
}

function showErrors(errors) {
  for (const [field, message] of Object.entries(errors)) showError(field, message);
  form.querySelector('[aria-invalid=true]:enabled')?.focus();
}

function updateChoices() {
  for (const input of choices) {
    const unavailable = remaining === null || Number(input.value) > remaining;
    input.disabled = submitting || unavailable;
    if (unavailable) input.checked = false;
  }
  submit.disabled = submitting || remaining === null || remaining === 0;
}

function setAvailability(count, message, state = '') {
  remaining = count;
  availability.textContent = message;
  availability.parentElement.dataset.state = state;
  retry.hidden = state !== 'error';
  updateChoices();
}

function showCount(count) {
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid space count');
  if (count === 0) {
    setAvailability(0, 'No spaces available. Please choose a different date.', 'full');
  } else {
    setAvailability(count, count + (count === 1 ? ' space' : ' spaces') + ' available for this date.', 'open');
  }
}

// Opening the HTML directly simulates reservations in this page only.
// Only quantities are kept. No guest details leave the page in this mode.
function preview(request, reserve = false) {
  const key = request.department + '/' + request.date;
  const used = previewUsed.get(key) || 0;
  const available = ParkingRules.previewCapacity[request.department] - used;
  if (!reserve || request.spaces > available) return { available };
  previewUsed.set(key, used + request.spaces);
  return { received: true };
}

async function checkAvailability() {
  checking?.abort();
  showError('spaces');
  problem.textContent = '';
  date.min = ParkingRules.today();
  if (!department.value || !ParkingRules.validDate(date.value)) {
    setAvailability(null, 'Select a department and date to check availability.');
    return;
  }
  const { signal } = checking = new AbortController();
  const query = { department: department.value, date: date.value };
  setAvailability(null, 'Checking availability…');
  try {
    if (mode === 'preview') {
      showCount(preview(query).available);
      return;
    }
    const response = await fetch('/api/availability?' + new URLSearchParams(query), { signal });
    if (!response.ok) throw new Error('Unavailable');
    const data = await response.json();
    if (!signal.aborted) showCount(data.available);
  } catch {
    if (!signal.aborted) setAvailability(null, 'Couldn’t check availability.', 'error');
  }
}

function setSubmitting(busy) {
  submitting = busy;
  for (const control of form.querySelectorAll('input:not([type=radio]), select, #clear')) {
    control.disabled = busy;
  }
  submit.querySelector('span').textContent = busy ? 'Submitting…' : 'Submit request';
  updateChoices();
}

function resetForm() {
  form.reset();
  for (const field of ['name', 'email', 'company', 'department', 'date', 'spaces']) showError(field);
  byId('result').hidden = true;
  form.hidden = false;
  checkAvailability();
  byId('name').focus();
}

function showReceipt(request) {
  const formatted = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(request.date + 'T00:00:00Z'));
  const summary = request.spaces + (request.spaces === 1 ? ' space' : ' spaces') +
    ' for ' + request.department + ' on ' + formatted + '.';
  const live = mode === 'live';
  form.reset();
  form.hidden = true;
  byId('result-heading').textContent = live ? 'Request received' : 'Preview complete';
  byId('summary').textContent = live
    ? 'Thank you. We received your request for ' + summary
    : 'You selected ' + summary + ' This was a preview. No request was sent to BYU.';
  byId('result').hidden = false;
  byId('result-heading').focus();
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitting || !remaining) return;
  const request = readForm();
  const errors = ParkingRules.validate(request);
  if (Object.keys(errors).length) {
    showErrors(errors);
    return;
  }
  problem.textContent = '';
  setSubmitting(true);
  try {
    let result;
    if (mode === 'preview') {
      result = preview(request, true);
    } else {
      const response = await fetch('/api/requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request)
      });
      if (![201, 409, 422].includes(response.status)) throw new Error('Request failed');
      result = await response.json();
    }
    if (result.received === true) {
      showReceipt(request);
    } else if (result.errors) {
      setSubmitting(false);
      showErrors(result.errors);
    } else {
      showCount(result.available);
      problem.textContent = 'Availability changed. Please review your selection.';
    }
  } catch {
    problem.textContent = 'We couldn’t confirm your request. Please check with your host before trying again.';
  } finally {
    setSubmitting(false);
  }
});

for (const field of [department, date]) {
  field.addEventListener('change', () => {
    showError(field.name, ParkingRules.validate(readForm())[field.name]);
    checkAvailability();
  });
}
for (const field of [byId('name'), byId('email'), byId('company')]) {
  field.addEventListener('blur', () => {
    if (!submitting) showError(field.name, ParkingRules.validate(readForm())[field.name]);
  });
  field.addEventListener('input', () => {
    if (field.hasAttribute('aria-invalid')) showError(field.name, ParkingRules.validate(readForm())[field.name]);
  });
}
for (const choice of choices) choice.addEventListener('change', () => showError('spaces'));
byId('clear').addEventListener('click', resetForm);
byId('again').addEventListener('click', resetForm);
retry.addEventListener('click', checkAvailability);
checkAvailability();
