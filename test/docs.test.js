'use strict';
// مستند واحد بتلات صيغ: استدعاء واحد بيطلّع PDF وWord وExcel من نفس المحتوى،
// والإكسل بيتبني من نفس النص (صفوف) مش من محتوى تاني.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => [], text: async () => '[]' });

const { runTool, docRowsFromMarkdown, markdownFromSheets } = require('../api/agent').__test;

let n = 0;
(async () => {
  const md = '# تقرير المبيعات\n\n## يناير\n- مبيعات 12000 جنيه\n- عملاء جدد 4\n\n| الشهر | المبيعات |\n| --- | --- |\n| فبراير | 15000 |\n';

  // 1) تلات صيغ من استدعاء واحد
  const arts = [];
  const out = await runTool('create_file', { kind: 'pdf', title: 'تقرير المبيعات', content: md }, arts, 'u-1', { host: 'yovia.test', plan: 'GO' });
  assert.strictEqual(arts.length, 3, 'تلات ملفات');
  const kinds = arts.map(a => a.kind).sort().join(',');
  assert.strictEqual(kinds, 'docx,pdf,xlsx', 'PDF وWord وExcel');
  assert.ok(arts.every(a => a.title === 'تقرير المبيعات'), 'نفس العنوان');
  assert.ok(arts.every(a => a.group && a.group === arts[0].group), 'نفس المجموعة = كارطة واحدة');
  assert.ok(/تلات|ثلاث|PDF/.test(out), 'الأداة بتقول للموديل إنها تلات صيغ');
  n++;

  // 2) نفس المحتوى في التلاتة
  const pdf = arts.find(a => a.kind === 'pdf');
  const docx = arts.find(a => a.kind === 'docx');
  const xlsx = arts.find(a => a.kind === 'xlsx');
  assert.strictEqual(pdf.content, docx.content, 'نفس النص');
  assert.ok(/تقرير المبيعات/.test(pdf.content));
  assert.ok(xlsx.sheets.length >= 1 && xlsx.sheets[0].rows.length > 2, 'الإكسل فيه صفوف');
  n++;

  // 3) تحويل الماركداون لصفوف
  const rows = docRowsFromMarkdown('تقرير', md);
  assert.ok(rows[0][0] === 'البند', 'صف العناوين');
  assert.ok(rows.some(r => r[0] === 'يناير'), 'العنوان اتاخد كقسم');
  assert.ok(rows.some(r => /مبيعات 12000/.test(r[1] || '')), 'البنود اتاخدت');
  assert.ok(rows.some(r => (r[0] || '').indexOf('فبراير') !== -1 || (r[1] || '').indexOf('فبراير') !== -1), 'جدول الماركداون اتحول لصفوف');
  n++;

  // 4) طلب إكسل: نفس المحتوى بيرجع PDF وWord كمان
  const arts2 = [];
  await runTool('create_file', { kind: 'xlsx', title: 'جرد', sheets: [{ name: 'المخزون', rows: [['الصنف', 'الكمية'], ['قهوة', '12'], ['سكر', '30']] }] }, arts2, 'u-1', { host: 'yovia.test', plan: 'GO' });
  assert.strictEqual(arts2.length, 3, 'تلات صيغ برضه');
  const p2 = arts2.find(a => a.kind === 'pdf');
  assert.ok(/قهوة/.test(p2.content), 'الـPDF فيه بيانات الورقة');
  assert.ok(/## المخزون/.test(p2.content), 'اسم الورقة كعنوان');
  const md2 = markdownFromSheets('جرد', [{ name: 'المخزون', rows: [['الصنف', 'الكمية'], ['قهوة', '12']] }]);
  assert.ok(/\| الصنف \| الكمية \|/.test(md2), 'جدول ماركداون');
  n++;

  // 5) مستند من غير محتوى: لسه بيطلّع تلات صيغ صالحة
  const arts3 = [];
  await runTool('create_file', { kind: 'docx', title: 'بدون نص' }, arts3, 'u-1', { host: 'yovia.test', plan: 'GO' });
  assert.strictEqual(arts3.length, 3);
  assert.ok(arts3.every(a => a.content && a.content.length > 5), 'فيه محتوى على الأقل بالعنوان');
  n++;

  console.log('docs: ' + n + ' groups passed');
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
