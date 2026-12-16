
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

let remaining = null;
let submitting = false;

function readForm() {
  const values = Object.fromEntries(new FormData(form));

  return {
    name: (values.name || '').trim(),
    email: (values.email || '').trim(),
    company: (values.company || '').trim(),
    department: values.department || '',
    date: values.date || '',
    spaces: Number(values.spaces),
    reason: (values.reason || '').trim()
  };
}

function showError(field, message = '') {
  byId(field + '-error').textContent = message;

  const controls = field === 'spaces'
    ? choices
    : [byId(field)];

  for (const control of controls) {
    if (message) {
      control.setAttribute('aria-invalid', 'true');
    } else {
      control.removeAttribute('aria-invalid');
    }
  }
}

function showErrors(errors) {
  for (const [field, message] of Object.entries(errors)) {
    showError(field, message);
  }

  form.querySelector('[aria-invalid=true]:enabled')?.focus();
}

function updateChoices() {
  for (const input of choices) {
    const unavailable =
      remaining === null ||
      Number(input.value) > remaining;

    input.disabled = submitting || unavailable;

    if (unavailable) input.checked = false;
  }

  submit.disabled =
    submitting ||
    remaining === null ||
    remaining === 0;
}

function setAvailability(count, message, state = '') {
  remaining = count;
  availability.textContent = message;
  availability.parentElement.dataset.state = state;
  retry.hidden = state !== 'error';

  updateChoices();
}

function showCount(count) {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error('Invalid space count');
  }

  if (count === 0) {
    setAvailability(
      0,
      'No spaces available. Please choose a different date.',
      'full'
    );
  } else {
    setAvailability(
      count,
      count + (count === 1 ? ' space' : ' spaces') +
      ' available for this date (simulated).',
      'open'
    );
  }
}

// Temporary simulated availability.
// Replace this with real Zoho availability later.
function checkAvailability() {
  showError('spaces');
  problem.textContent = '';
  date.min = ParkingRules.today();

  if (!department.value ||
      !ParkingRules.validDate(date.value)) {
    setAvailability(
      null,
      'Select a department and date to check availability.'
    );
    return;
  }

  try {
    const count =
      ParkingRules.previewCapacity[department.value];

    showCount(count);
  } catch (error) {
    console.error(error);

    setAvailability(
      null,
      'Couldn’t check availability.',
      'error'
    );
  }
}

function setSubmitting(busy) {
  submitting = busy;

  for (const control of form.querySelectorAll(
    'input:not([type=radio]), select, #clear'
  )) {
    control.disabled = busy;
  }

  submit.querySelector('span').textContent =
    busy ? 'Submitting…' : 'Submit request';

  updateChoices();
}

function resetForm() {
  form.reset();

  for (const field of [
    'name',
    'email',
    'company',
    'department',
    'date',
    'spaces',
    'reason'
  ]) {
    showError(field);
  }

  setSubmitting(false);

  byId('result').hidden = true;
  form.hidden = false;

  checkAvailability();
  byId('name').focus();
}

// Transfer the custom form's data to Zoho.
function submitToZoho(request) {
  const zohoForm = byId(
    'webform2349346000051156816'
  );

  if (!zohoForm) {
    throw new Error('Zoho form not found.');
  }

  const formattedDate = new Intl.DateTimeFormat(
    'en-US',
    {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    }
  ).format(new Date(request.date + 'T00:00:00Z'));

  const fields = {
    NAME: request.name,
    Email: request.email,
    COBJ21CF4: request.company,
    COBJ21CF2: request.department,
    COBJ21CF52: formattedDate,
    COBJ21CF52hour: '12',
    COBJ21CF52minute: '00',
    COBJ21CF52ampm: 'AM',
    COBJ21CF53: String(request.spaces),
    COBJ21CF1: request.reason
  };

  for (const [name, value] of Object.entries(fields)) {
    const field = zohoForm.elements.namedItem(name);

    if (!field) {
      throw new Error('Missing Zoho field: ' + name);
    }

    field.value = value;

    if (field.value !== value) {
      throw new Error('Could not populate Zoho field: ' + name);
    }
  }

  const zohoSubmit = zohoForm.querySelector(
    '[type="submit"]'
  );

  if (!zohoSubmit || zohoSubmit.disabled) {
    throw new Error('Zoho submit button unavailable.');
  }

  // Reveal Zoho during testing so its validation
  // and confirmation messages are visible.
  byId('zoho-container').hidden = false;

  // Trigger Zoho's own submission logic.
  zohoSubmit.click();
}

// Handle the custom website's Submit button.
form.addEventListener('submit', event => {
  event.preventDefault();

  if (submitting || !remaining) return;

  const request = readForm();
  const errors = ParkingRules.validate(request);

  if (Object.keys(errors).length) {
    showErrors(errors);
    return;
  }

  if (request.spaces > remaining) {
    showError(
      'spaces',
      'Not enough spaces available.'
    );
    return;
  }

  problem.textContent = '';

  if (mode !== 'zoho-test') {
    problem.textContent = 'Zoho test mode is not enabled.';
    return;
  }

  try {
    setSubmitting(true);

    submitToZoho(request);

    // This is not confirmation of a successful submission.
    problem.textContent =
      'Submission initiated. Check the Zoho response below.';

  } catch (error) {
    console.error('Zoho submission error:', error);

    setSubmitting(false);

    problem.textContent =
      'Unable to submit your parking request. ' +
      error.message;
  }
});

// Recheck availability when department or date changes.
for (const field of [department, date]) {
  field.addEventListener('change', () => {
    showError(
      field.name,
      ParkingRules.validate(readForm())[field.name]
    );

    checkAvailability();
  });
}

// Validate individual fields as the visitor fills them out.
for (const field of [
  byId('name'),
  byId('email'),
  byId('company'),
  byId('reason')
]) {
  field.addEventListener('blur', () => {
    if (!submitting) {
      showError(
        field.name,
        ParkingRules.validate(readForm())[field.name]
      );
    }
  });

  field.addEventListener('input', () => {
    if (field.hasAttribute('aria-invalid')) {
      showError(
        field.name,
        ParkingRules.validate(readForm())[field.name]
      );
    }
  });
}

for (const choice of choices) {
  choice.addEventListener('change', () => {
    showError('spaces');
  });
}

byId('clear').addEventListener('click', resetForm);
byId('again').addEventListener('click', resetForm);

retry.addEventListener('click', checkAvailability);

checkAvailability();
