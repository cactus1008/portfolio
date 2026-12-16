
 // Shared by the guest form and the request handler.
const ParkingRules = (() => {
  const departments = ['BCC', "Dean's Office"];
  const previewCapacity = { BCC: 8, "Dean's Office": 4 };
  const maxSpaces = 3;

  const campusClock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Denver',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });

  function today(now = new Date()) {
    return campusClock.format(now);
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

    const date = new Date(value + 'T00:00:00Z');

    return Number.isFinite(date.getTime()) &&
      date.toISOString().startsWith(value) &&
      value >= today();
  }

  function validEmail(value) {
    if (typeof value !== 'string' || /[\r\n]/.test(value)) return false;

    const email = value.trim();
    const [local, domain, extra] = email.split('@');

    if (!local || !domain || extra !== undefined ||
        local.length > 64 || email.length > 100) return false;

    if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
        local.startsWith('.') ||
        local.endsWith('.') ||
        local.includes('..')) return false;

    const labels = domain.split('.');

    return labels.length >= 2 &&
      labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) &&
      /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/i.test(labels.at(-1));
  }

  function validate(request) {
    const errors = {};

    const {
      name,
      email,
      company,
      department,
      date,
      spaces,
      reason
    } = request;

    if (typeof name !== 'string' ||
        !name.trim() ||
        name.length > 120 ||
        /[\x00-\x1f]/.test(name))
      errors.name = 'Enter your full name.';

    if (!validEmail(email))
      errors.email = 'Enter a valid email address, such as you@example.com.';

    if (typeof company !== 'string' ||
        !company.trim() ||
        company.length > 160 ||
        /[\x00-\x1f]/.test(company))
      errors.company = 'Enter your company name (160 characters or fewer).';

    if (!departments.includes(department))
      errors.department = 'Select the department you’re visiting.';

    if (!validDate(date))
      errors.date = 'Choose today or a future visit date.';

    if (!Number.isInteger(spaces) ||
        spaces < 1 ||
        spaces > maxSpaces)
      errors.spaces = 'Choose how many spaces you need.';

    if (typeof reason !== 'string' || !reason.trim())
      errors.reason = 'Enter your reason for visiting.';

    return errors;
  }

  return {
    departments,
    previewCapacity,
    maxSpaces,
    today,
    validDate,
    validEmail,
    validate
  };
})();

if (typeof module !== 'undefined') module.exports = ParkingRules;
