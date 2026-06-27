// ============================================
// ملف: server.js
// الوصف: السيرفر الرئيسي للموقع (Express + Supabase)
// الزائر يدخل / ويشوف التصاميم
// الأدمن يضغط على زر "تسجيل دخول" ويدخل الباسورد فيظهر له لوحة التحكم
// في نفس الرابط /  بدون رابط مختلف
// ============================================

require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 3000;

// ----------- إعداد استقبال الصور في الذاكرة (قبل رفعها لـ Supabase) -----------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // أقصى حجم للصورة: 5 ميجا
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('من فضلك ارفع صورة فقط (jpg, png, webp...)'));
    }
  }
});

// ----------- الاتصال بـ Supabase -----------
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// ----------- إعدادات Express -----------
app.set('view engine', 'ejs');
app.set('views', './views');

app.use(express.static('public'));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// ----------- إعداد الجلسات (Session) لتسجيل دخول الأدمن -----------
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this-secret',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000 // الجلسة تفضل شغالة يوم كامل (24 ساعة)
  }
}));

// ----------- دالة مساعدة: التأكد إن الأدمن مسجل دخول -----------
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  return res.status(401).json({ success: false, message: 'غير مسموح، سجل دخول الأول' });
}

// ===========================================================
// المسار الرئيسي: نفس الصفحة للزائر والأدمن
// لو الأدمن مسجل دخول (فيه session) -> isAdmin = true ويظهر له لوحة التحكم
// لو زائر عادي -> isAdmin = false ويظهر له التصاميم بس
// ===========================================================
app.get('/', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('invitations')
      .select('*')
      .order('created_at', { ascending: false });

    const invitations = error ? [] : data;
    const isAdmin = !!(req.session && req.session.isAdmin);

    res.render('index', { invitations, isAdmin });
  } catch (err) {
    console.error('خطأ غير متوقع:', err.message);
    res.render('index', { invitations: [], isAdmin: false });
  }
});

// ===========================================================
// تسجيل دخول الأدمن (من الفورم المنبثق في الصفحة الرئيسية)
// ===========================================================
app.post('/login', (req, res) => {
  const { password } = req.body;

  if (password && password === process.env.ADMIN_PASSWORD) {
    req.session.isAdmin = true;
    return res.json({ success: true });
  }

  return res.status(401).json({ success: false, message: 'كلمة السر غير صحيحة' });
});

// ===========================================================
// تسجيل خروج الأدمن
// ===========================================================
app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

// ===========================================================
// إضافة تصميم جديد (POST) - محمي، للأدمن فقط
// upload.single('image') يستقبل الصورة المرفوعة من الفورم
// ===========================================================
app.post('/add', requireAdmin, upload.single('image'), async (req, res) => {
  try {
    const { title, category, description } = req.body;
    const file = req.file;

    if (!title || !category || !file) {
      return res.status(400).send('من فضلك أدخل كل الحقول المطلوبة (الاسم، القسم، الصورة)');
    }

    // ----- 1) تجهيز اسم فريد للصورة عشان لا تتكرر -----
    const fileExt = file.originalname.split('.').pop();
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}.${fileExt}`;

    // ----- 2) رفع الصورة إلى Supabase Storage (bucket: invitation-images) -----
    const { error: uploadError } = await supabase
      .storage
      .from('invitation-images')
      .upload(fileName, file.buffer, {
        contentType: file.mimetype
      });

    if (uploadError) {
      console.error('خطأ في رفع الصورة:', uploadError.message);
      return res.status(500).send('حدث خطأ أثناء رفع الصورة');
    }

    // ----- 3) جلب الرابط العام للصورة بعد رفعها -----
    const { data: publicUrlData } = supabase
      .storage
      .from('invitation-images')
      .getPublicUrl(fileName);

    const image_url = publicUrlData.publicUrl;

    // ----- 4) حفظ بيانات التصميم في الجدول مع رابط الصورة -----
    const { error } = await supabase
      .from('invitations')
      .insert([
        {
          title,
          category,
          image_url,
          description: description || ''
        }
      ]);

    if (error) {
      console.error('خطأ في إضافة التصميم:', error.message);
      return res.status(500).send('حدث خطأ أثناء إضافة التصميم');
    }

    res.redirect('/');
  } catch (err) {
    console.error('خطأ غير متوقع:', err.message);
    res.status(500).send('حدث خطأ غير متوقع');
  }
});


app.post('/delete/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;

   
    const { data: item, error: fetchError } = await supabase
      .from('invitations')
      .select('image_url')
      .eq('id', id)
      .single();

    if (!fetchError && item && item.image_url) {
  
      const fileName = item.image_url.split('/invitation-images/').pop();
      if (fileName) {
        await supabase.storage.from('invitation-images').remove([fileName]);
      }
    }

    // ----- 2) حذف السطر من الجدول -----
    const { error } = await supabase
      .from('invitations')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('خطأ في الحذف:', error.message);
      return res.status(500).send('حدث خطأ أثناء حذف التصميم');
    }

    res.redirect('/');
  } catch (err) {
    console.error('خطأ غير متوقع:', err.message);
    res.status(500).send('حدث خطأ غير متوقع');
  }
});

app.listen(PORT, () => {
  console.log(`✅ السيرفر شغال على: http://localhost:${PORT}`);
  console.log(`🔐 باسورد الأدمن موجود في ملف .env`);
});
