/* قائمة مهام بـ localStorage: إضافة/تعديل/حذف/تبديل حالة — نفس النمط يشتغل مع أي بيانات */
const YVStore = {
  key: 'yv-items',
  all: function () { try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch (e) { return []; } },
  save: function (list) { localStorage.setItem(this.key, JSON.stringify(list)); return list; },
  add: function (text) {
    const list = this.all();
    list.unshift({ id: Date.now(), text: text, done: false });
    return this.save(list);
  },
  toggle: function (id) {
    return this.save(this.all().map(function (x) { return x.id === id ? Object.assign({}, x, { done: !x.done }) : x; }));
  },
  remove: function (id) { return this.save(this.all().filter(function (x) { return x.id !== id; })); }
};
function yvRenderList(host) {
  if (!host) return;
  host.innerHTML = '';
  YVStore.all().forEach(function (item) {
    const row = document.createElement('div');
    row.className = 'yv-row' + (item.done ? ' done' : '');
    row.innerHTML = '<label><input type="checkbox" ' + (item.done ? 'checked' : '') + '> <span></span></label><button aria-label="حذف">✕</button>';
    row.querySelector('span').textContent = item.text;
    row.querySelector('input').addEventListener('change', function () { YVStore.toggle(item.id); yvRenderList(host); });
    row.querySelector('button').addEventListener('click', function () { YVStore.remove(item.id); yvRenderList(host); });
    host.appendChild(row);
  });
}
