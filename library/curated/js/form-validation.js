/* تحقق من فورم: [data-validate] + كل حقل [data-rule="required|email|phone|min:6"] */
document.querySelectorAll('[data-validate]').forEach(function (form) {
  const rules = {
    required: function (v) { return v.trim().length > 0; },
    email: function (v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); },
    phone: function (v) { return /^(\+?2?0?1[0125]\d{8}|0\d{9,10})$/.test(v.replace(/\s|-/g, '')); },
    number: function (v) { return /^\d+(\.\d+)?$/.test(v); }
  };
  function checkField(el) {
    const list = (el.dataset.rule || '').split('|').filter(Boolean);
    const v = el.value || '';
    for (const rule of list) {
      const [name, arg] = rule.split(':');
      let ok = true;
      if (name === 'min') ok = v.length >= Number(arg || 0);
      else if (name === 'max') ok = v.length <= Number(arg || 0);
      else if (rules[name]) ok = rules[name](v);
      if (!ok) return (el.dataset.msg || 'القيمة غير صحيحة');
    }
    return '';
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    let firstBad = null;
    form.querySelectorAll('[data-rule]').forEach(function (el) {
      const msg = checkField(el);
      const err = el.parentElement.querySelector('.yv-err');
      el.setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (err) { err.textContent = msg; err.hidden = !msg; }
      if (msg && !firstBad) firstBad = el;
    });
    if (firstBad) { firstBad.focus(); return; }
    if (typeof form.dataset.success === 'string') window.yvToast && window.yvToast(form.dataset.success, 'success');
  });
});
