document.addEventListener("DOMContentLoaded", () => {
  /* =========================================
     1. تشغيل شاشة البداية بالكتابة الزجاجية
  ========================================= */
  const text = "WHATT CHATT";
  const container = document.getElementById("typing-text");
  const splashScreen = document.getElementById("splash-screen");

  let index = 0;
  const typingSpeed = 140; // سرعة ظهور كل حرف بالمللي ثانية

  function typeLetter() {
    if (index < text.length) {
      const span = document.createElement("span");
      span.className = "glass-letter";
      span.innerHTML = text[index] === " " ? "&nbsp;" : text[index];
      container.appendChild(span);
      index++;
      setTimeout(typeLetter, typingSpeed);
    }
  }

  // بدء كتابة الكلمة فور فتح الرابط
  typeLetter();

  // إخفاء شاشة البداية بعد 3 ثواني
  setTimeout(() => {
    if (splashScreen) {
      splashScreen.classList.add("fade-out");
      setTimeout(() => {
        splashScreen.remove();
      }, 600);
    }
  }, 3000);

  /* =========================================
     2. برمجة زر تسجيل الدخول بحساب Google
  ========================================= */
  const googleLoginBtn = document.getElementById("google-login-btn");

  if (googleLoginBtn) {
    googleLoginBtn.addEventListener("click", async () => {
      const btnText = googleLoginBtn.querySelector("span");
      try {
        googleLoginBtn.disabled = true;
        btnText.textContent = "جاري التحويل إلى Google...";

        // ضع هنا كود تسجيل الدخول الخاص بك (مثل Firebase signInWithPopup)
        // مثال:
        // const provider = new GoogleAuthProvider();
        // await signInWithPopup(auth, provider);

      } catch (error) {
        console.error("خطأ أثناء تسجيل الدخول:", error);
        googleLoginBtn.disabled = false;
        btnText.textContent = "المتابعة باستخدام Google";
      }
    });
  }
});
