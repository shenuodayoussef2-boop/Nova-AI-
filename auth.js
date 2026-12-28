
const supabaseClient = window.novaSupabase;

const authForm = document.getElementById("authForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const nameInput = document.getElementById("name");
const nameField = document.getElementById("nameField");
const submitBtn = document.getElementById("submitBtn");
const switchBtn = document.getElementById("switchBtn");
const switchText = document.getElementById("switchText");
const formTitle = document.getElementById("formTitle");
const formSubtitle = document.getElementById("formSubtitle");
const messageBox = document.getElementById("message");

const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");
const forgotPasswordField = document.getElementById("forgotPasswordField");

let isSignup = false;


/* =========================
   رسائل النظام
========================= */

function showMessage(text, type = "error") {
    messageBox.textContent = text;
    messageBox.className = `message show ${type}`;
}

function clearMessage() {
    messageBox.textContent = "";
    messageBox.className = "message";
}


/* =========================
   التبديل بين الدخول والتسجيل
========================= */

switchBtn.addEventListener("click", function (event) {

    event.preventDefault();

    isSignup = !isSignup;

    clearMessage();

    if (isSignup) {

        formTitle.textContent = "اعمل حساب جديد 🚀";
        formSubtitle.textContent = "سجّل حسابك وابدأ تستخدم Nova AI";

        submitBtn.textContent = "إنشاء الحساب";

        switchText.textContent = "عندك حساب بالفعل؟";
        switchBtn.textContent = "تسجيل الدخول";

        nameField.style.display = "block";
        nameInput.required = true;

        passwordInput.autocomplete = "new-password";

        if (forgotPasswordField) {
            forgotPasswordField.style.display = "none";
        }

    } else {

        formTitle.textContent = "أهلاً بيك في Nova AI 👋";
        formSubtitle.textContent = "سجّل دخولك وكمل مع Nova";

        submitBtn.textContent = "تسجيل الدخول";

        switchText.textContent = "معندكش حساب؟";
        switchBtn.textContent = "إنشاء حساب";

        nameField.style.display = "none";
        nameInput.required = false;

        passwordInput.autocomplete = "current-password";

        if (forgotPasswordField) {
            forgotPasswordField.style.display = "block";
        }
    }
});


/* =========================
   استعادة كلمة المرور
========================= */

if (forgotPasswordBtn) {

    forgotPasswordBtn.addEventListener("click", async function (event) {

        event.preventDefault();

        clearMessage();

        const email = emailInput.value.trim();

        if (!email) {
            showMessage("اكتب بريدك الإلكتروني الأول.");
            emailInput.focus();
            return;
        }

        if (!supabaseClient) {
            showMessage("Supabase مش متصل.");
            return;
        }

        forgotPasswordBtn.disabled = true;

        forgotPasswordBtn.textContent = "جاري إرسال الرابط...";

        try {

            const { error } =
                await supabaseClient.auth.resetPasswordForEmail(
                    email,
                    {
                        redirectTo:
                            window.location.origin +
                            "/reset-password.html"
                    }
                );

            if (error) {
                throw error;
            }

            showMessage(
                "لو البريد مسجل، هتوصلك رسالة لإعادة تعيين كلمة المرور. راجع صندوق الوارد والرسائل غير المرغوب فيها.",
                "success"
            );

        } catch (error) {

            console.error("NOVA PASSWORD RESET ERROR:", error);

            showMessage(
                "حصلت مشكلة أثناء إرسال رابط استعادة كلمة المرور."
            );

        } finally {

            forgotPasswordBtn.disabled = false;

            forgotPasswordBtn.textContent = "هل نسيت كلمة المرور؟";

        }

    });

}


/* =========================
   تسجيل الدخول / إنشاء الحساب
========================= */

authForm.addEventListener("submit", async function (event) {

    event.preventDefault();

    clearMessage();

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const name = nameInput.value.trim();

    if (!email || !password) {
        showMessage("اكتب الإيميل والباسورد الأول.");
        return;
    }

    if (isSignup && !name) {
        showMessage("اكتب اسمك الأول.");
        return;
    }

    if (!supabaseClient) {
        showMessage("Supabase مش متصل.");
        console.error("Nova: Supabase client missing.");
        return;
    }

    submitBtn.disabled = true;

    submitBtn.textContent = isSignup
        ? "جاري إنشاء الحساب..."
        : "جاري تسجيل الدخول...";

    try {

        /* =========================
           إنشاء حساب
        ========================= */

        if (isSignup) {

            const { data, error } =
                await supabaseClient.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        data: {
                            name: name
                        }
                    }
                });

            console.log("SIGN UP RESULT:", data);
            console.log("SIGN UP ERROR:", error);

            if (error) {
                throw error;
            }

            if (!data.session) {

                showMessage(
                    "الحساب اتعمل ✅ افتح إيميلك واضغط رابط التأكيد، وبعدها سجل دخول.",
                    "success"
                );

                return;
            }

            showMessage(
                "تم إنشاء الحساب 🎉",
                "success"
            );

            window.location.replace("index.html");

            return;
        }


        /* =========================
           تسجيل الدخول
        ========================= */

        const { data, error } =
            await supabaseClient.auth.signInWithPassword({
                email: email,
                password: password
            });

        console.log("LOGIN RESULT:", data);
        console.log("LOGIN ERROR:", error);

        if (error) {
            throw error;
        }

        if (!data.session) {
            throw new Error("تم الدخول لكن Session مش موجودة.");
        }

        // ترحيب مرة واحدة بس لكل حساب (السيرفر بيرفض يبعت تاني لو اتبعت قبل كده)
        try {
            const _t = data.session && data.session.access_token;
            if (_t) {
                fetch("/api/plan?action=welcome", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: "Bearer " + _t },
                    body: JSON.stringify({})
                }).catch(function () {});
            }
        } catch (e) {}

        showMessage(
            "تم تسجيل الدخول ✅",
            "success"
        );

        window.location.replace("index.html");

    } catch (error) {

        console.error("NOVA AUTH ERROR:", error);

        showMessage(
            getArabicAuthError(error)
        );

    } finally {

        submitBtn.disabled = false;

        submitBtn.textContent = isSignup
            ? "إنشاء الحساب"
            : "تسجيل الدخول";
    }
});


/* =========================
   رسائل الأخطاء بالعربي
========================= */

function getArabicAuthError(error) {

    const msg =
        String(error?.message || "").toLowerCase();

    if (msg.includes("invalid login credentials")) {
        return "الإيميل أو الباسورد غلط.";
    }

    if (msg.includes("email not confirmed")) {
        return "أكد إيميلك الأول من الرسالة اللي اتبعتتلك.";
    }

    if (
        msg.includes("password") &&
        msg.includes("at least")
    ) {
        return "الباسورد لازم يكون 6 حروف أو أكتر.";
    }

    if (msg.includes("user already registered")) {
        return "الإيميل ده مسجل بالفعل، جرّب تسجيل الدخول.";
    }

    if (msg.includes("rate limit")) {
        return "استنى شوية وجرب تاني.";
    }

    return error?.message || "حصلت مشكلة، جرّب تاني.";
}
