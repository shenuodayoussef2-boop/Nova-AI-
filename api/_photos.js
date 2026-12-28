// صور الأكل في المواقع المبنية: مجموعة صغيرة متحقق منها، كل صورة مربوطة بفئة،
// ومفيش أي صورة عشوائية. لو مفيش صورة مناسبة للفئة، بنحط بلوك مصمم بدل صورة غلط.
// كل الروابط من ويكيميديا كومنز (ملفات حرة) ومتحقق إنها بترجع 200 image/*.
const CATS = {
  grill: {
    ar: ['مشويات', 'مشاوي', 'مشاوى', 'مشوي', 'مشوية', 'كباب', 'كفتة', 'شيش', 'ريش', 'ضاني', 'تكة', 'برجر', 'شاورما', 'فراخ مشوية', 'دجاج مشوي'],
    en: ['grill', 'kebab', 'kofta', 'bbq', 'barbecue', 'shawarma', 'steak', 'mixed grill'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Doner_kebab_takeaway_focus_2.jpg/1280px-Doner_kebab_takeaway_focus_2.jpg']
  },
  koshari: {
    ar: ['كشري', 'كشرى'],
    en: ['koshari', 'kushari', 'koshary'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/Egyptian_food_Koshary.jpg/1280px-Egyptian_food_Koshary.jpg']
  },
  mezze: {
    ar: ['مقبلات', 'محشي', 'ورق عنب', 'متبل', 'بابا غنوج', 'مزة', 'مازة', 'سلطة بلدي', 'فتة'],
    en: ['mezze', 'meze', 'appetizer', 'starter'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/8/82/Mezze%2C_Ehrenbach.jpg/1280px-Mezze%2C_Ehrenbach.jpg']
  },
  dessert: {
    ar: ['حلويات', 'حلو', 'كنافة', 'بسبوسة', 'أم علي', 'ام علي', 'رز بلبن', 'بقلاوة', 'بسبوسه', 'كيك', 'آيس كريم', 'ايس كريم'],
    en: ['dessert', 'kunafa', 'knafeh', 'baklava', 'basbousa', 'cake', 'sweet', 'ice cream'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/Baklava_2.jpg/1280px-Baklava_2.jpg',
           'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/Baklava_-_Turkish_special%2C_80-ply.JPEG/1280px-Baklava_-_Turkish_special%2C_80-ply.JPEG']
  },
  drinks: {
    ar: ['مشروبات', 'عصير', 'عصائر', 'مانجو', 'برتقال', 'ليمون', 'سموزي', 'مياه', 'شاي', 'كركديه', 'تمر هندي'],
    en: ['drink', 'juice', 'smoothie', 'mango', 'lemonade', 'tea', 'beverage'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/Glass_of_Mango_Juice.jpg/1280px-Glass_of_Mango_Juice.jpg']
  },
  fish: {
    ar: ['سمك', 'أسماك', 'اسماك', 'جمبري', 'سي فود', 'بحري', 'سالمون', 'بلطي', 'بوري'],
    en: ['fish', 'seafood', 'shrimp', 'salmon', 'grilled fish'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e8/Grilled_fish%2C_Lazaru%27s_Restaurant%2C_New_Urbane_Hotel%2C_2025_%2801%29.jpg/1280px-Grilled_fish%2C_Lazaru%27s_Restaurant%2C_New_Urbane_Hotel%2C_2025_%2801%29.jpg',
           'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/00/01_Food_in_Gran_Canaria_-_fish_and_seafood_mixed_grill_plate.jpg/1280px-01_Food_in_Gran_Canaria_-_fish_and_seafood_mixed_grill_plate.jpg']
  },
  pizza: {
    ar: ['بيتزا', 'بيتزه', 'معجنات', 'فطير', 'بيتزا مارجريتا'],
    en: ['pizza', 'margherita'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/6/60/Pizza_2023.jpg/1280px-Pizza_2023.jpg',
           'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7e/Vegetarian_Pizza.jpg/1280px-Vegetarian_Pizza.jpg']
  },
  cafe: {
    ar: ['قهوة', 'كافيه', 'كافي', 'كابتشينو', 'لاتيه', 'إسبريسو', 'اسبرسو', 'مشروب ساخن'],
    en: ['coffee', 'cafe', 'cappuccino', 'latte', 'espresso'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/A_small_cup_of_coffee.JPG/1280px-A_small_cup_of_coffee.JPG',
           'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Gray_espresso_cup_with_amaretto.jpg/1280px-Gray_espresso_cup_with_amaretto.jpg']
  },
  salad: {
    ar: ['سلطة', 'سلطات', 'فتوش', 'تبولة', 'خضار', 'جرين سلاد'],
    en: ['salad', 'fattoush', 'tabbouleh', 'greens'],
    urls: ['https://thumb.wikimedia.org/wikipedia/commons/thumb/9/94/Salad_platter.jpg/1280px-Salad_platter.jpg',
           'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/62/Vegetable_Salad_Cuisine.jpg/1280px-Vegetable_Salad_Cuisine.jpg']
  }
};

function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

// بيرجّع اسم الفئة اللي النص بيتكلم عنها، أو null لو مفيش تطابق واضح
function classify(text) {
  const t = norm(text);
  if (!t) return null;
  // ترتيب بالأخص أولًا: الطبق المحدد (سمك/كشري/بيتزا…) بيكسب على «مشوي» العامة،
  // والمشويات آخر واحد عشان «سمك مشوي» تبقى سمك مش مشويات.
  const order = ['fish', 'koshari', 'pizza', 'dessert', 'drinks', 'cafe', 'salad', 'mezze', 'grill'];
  for (const cat of order) {
    let score = 0;
    CATS[cat].ar.concat(CATS[cat].en).forEach(function (a) {
      const k = norm(a);
      if (k && t.indexOf(k) !== -1) score += k.length >= 5 ? 2 : 1;
    });
    if (score >= 1) return cat;
  }
  return null;
}

function hash(s) {
  let h = 0;
  const t = String(s || '');
  for (let i = 0; i < t.length; i++) { h = (h * 31 + t.charCodeAt(i)) | 0; }
  return Math.abs(h);
}

function pick(cat, seed) {
  const c = CATS[cat];
  if (!c || !c.urls.length) return '';
  return c.urls[hash(seed || cat) % c.urls.length];
}

// بلوك مصمم بدل صورة غلط: نفس لون هوية يوفيا، بنقشة خفيفة، ومكتوب عليه اسم الطبق
function placeholder(alt) {
  const label = String(alt || '').replace(/[<>&"]/g, '').trim().slice(0, 40);
  return '<div class="yv-photo-ph" role="img" aria-label="' + label + '"' +
    ' style="display:flex;align-items:center;justify-content:center;min-height:180px;border-radius:16px;' +
    'background:#111827;background-image:radial-gradient(circle at 20% 20%,rgba(255,255,255,.10),transparent 55%),radial-gradient(circle at 80% 80%,rgba(255,255,255,.07),transparent 55%);' +
    'color:#f9fafb;font-weight:700;font-size:15px;letter-spacing:.2px;text-align:center;padding:18px">' +
    (label || 'صورة قريبًا') + '</div>';
}

// هل النشاط مطعم/أكل؟ بيحدد هل نستخدم صور الأكل أصلًا
function isFoodBrief(brief) {
  return /(مطعم|مطاعم|كافيه|كافي|قهوة|مقهى|أكل|اكل|طعام|وجبات|وجبة|مشويات|كشري|حلويات|فطار|عشاء|غداء|بيتزا|سمك|فراخ|restaurant|cafe|coffee|food|menu|dining|bakery|grill)/i.test(String(brief || ''));
}

module.exports = { CATS: CATS, classify: classify, pick: pick, placeholder: placeholder, isFoodBrief: isFoodBrief, norm: norm };
