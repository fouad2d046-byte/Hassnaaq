// ============================================
// ملف: public/js/main.js
// الوصف: الفلترة الفورية + التعامل مع فورم تسجيل دخول الأدمن
// ============================================

document.addEventListener('DOMContentLoaded', () => {

  // ---------- 1) الفلترة الفورية للتصاميم ----------
  const filterButtons = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('.card');

  filterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      filterButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const selectedCategory = btn.getAttribute('data-category');

      cards.forEach(card => {
        const cardCategory = card.getAttribute('data-category');
        if (selectedCategory === 'all' || cardCategory === selectedCategory) {
          card.style.display = 'flex';
        } else {
          card.style.display = 'none';
        }
      });
    });
  });

  // ---------- 2) فتح وقفل فورم تسجيل الدخول المنبثق ----------
  const openLoginBtn = document.getElementById('openLoginBtn');
  const closeLoginBtn = document.getElementById('closeLoginBtn');
  const loginModal = document.getElementById('loginModal');
  const loginForm = document.getElementById('loginForm');
  const passwordInput = document.getElementById('passwordInput');
  const loginError = document.getElementById('loginError');

  if (openLoginBtn) {
    openLoginBtn.addEventListener('click', () => {
      loginModal.classList.add('active');
      passwordInput.focus();
    });
  }

  if (closeLoginBtn) {
    closeLoginBtn.addEventListener('click', () => {
      loginModal.classList.remove('active');
      loginError.textContent = '';
    });
  }

  // قفل الفورم لو ضغط الزائر برّه الصندوق
  if (loginModal) {
    loginModal.addEventListener('click', (e) => {
      if (e.target === loginModal) {
        loginModal.classList.remove('active');
        loginError.textContent = '';
      }
    });
  }

  // ---------- 3) إرسال طلب تسجيل الدخول ----------
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      loginError.textContent = '';

      try {
        const response = await fetch('/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: passwordInput.value })
        });

        const result = await response.json();

        if (result.success) {
          // تسجيل الدخول تم بنجاح -> أعد تحميل الصفحة لتظهر لوحة التحكم
          window.location.reload();
        } else {
          loginError.textContent = result.message || 'كلمة السر غير صحيحة';
        }
      } catch (err) {
        loginError.textContent = 'حدث خطأ، حاول مرة أخرى';
      }
    });
  }

  // ---------- 4) معاينة الصورة المختارة قبل الرفع ----------
  const imageInput = document.getElementById('image');
  const imagePreview = document.getElementById('imagePreview');

  if (imageInput) {
    imageInput.addEventListener('change', () => {
      const file = imageInput.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (e) => {
          imagePreview.src = e.target.result;
          imagePreview.style.display = 'block';
        };
        reader.readAsDataURL(file);
      } else {
        imagePreview.style.display = 'none';
      }
    });
  }

  // ---------- 5) مؤشر تحميل أثناء رفع التصميم (الصورة محتاجة وقت) ----------
  const addForm = document.querySelector('.add-form');
  if (addForm) {
    addForm.addEventListener('submit', () => {
      const submitBtn = addForm.querySelector('.submit-btn');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = '⏳ جاري الرفع... برجاء الانتظار';
      }
    });
  }

});
