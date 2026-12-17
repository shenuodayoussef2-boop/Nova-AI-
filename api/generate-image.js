
// مقفول (17 ديسمبر 2026): المسار ده كان بيبعت وصف المستخدم لموديل صور على الطبقة المجانية
// من Google، وشروط الطبقة المجانية بتمنع إرسال أي محتوى شخصي أو سري، والوصف نفسه ممكن
// يكون شخصي. مفيش أي صفحة في التطبيق الرئيسي بتنادي المسار ده (كان بيستخدمه code-workspace
// عن طريق script.js)، فتوليد الصور بقى من أداة الصور في الشات (Pollinations) بس.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  return res.status(503).json({
    error: "توليد الصور من المسار ده متوقف. استخدم أداة الصور في الشات."
  });
}
