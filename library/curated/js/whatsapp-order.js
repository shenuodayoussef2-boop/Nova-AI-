/* زرار طلب واتساب: بيجمع محتوى السلة/الفورم في رسالة ويفتح wa.me برقم المحل */
function yvWhatsAppOrder(phone, lines) {
  const text = ['طلب جديد:', ''].concat(lines).join('\n');
  const url = 'https://wa.me/' + String(phone).replace(/[^\d]/g, '') + '?text=' + encodeURIComponent(text);
  window.open(url, '_blank');
}
// مثال: زرار بيجمع كل صفوف السلة
document.querySelectorAll('[data-wa-order]').forEach(function (btn) {
  btn.addEventListener('click', function () {
    const lines = Array.from(document.querySelectorAll('[data-wa-item]')).map(function (el) {
      return '• ' + el.querySelector('[data-name]').textContent + ' × ' + el.querySelector('[data-qty]').value;
    });
    yvWhatsAppOrder(btn.dataset.waOrder, lines);
  });
});
