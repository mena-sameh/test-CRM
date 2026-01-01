// auth.js - ملف المصادقة والتحقق الذكي
"use strict";

// ================ تكوين الروابط الأساسية ================
const API_CONFIG = {
    // رابط التحقق من الكود
    VERIFY_API: "https://script.google.com/macros/s/AKfycbyXyhZPA-xMWsal6fpi-8dXV7hHBfjm8XEwGnHAAxEwSJAK3Qlcjh0zy3EOXbe6yGNm/exec",
    
    // رابط حفظ سجل الدخول
    LOGIN_RECORD_API: "https://script.google.com/macros/s/AKfycbzfpHuNaSs-96CSVnrDHtcf9_gRsJvbWZfs0cz3K4U81wkjogA1zbAUy11C71aOMY1eSA/exec",
    
    // الصفحات الداخلية
    PAGES: {
        LICENSE: "license.html",
        PRICING: "pricing.html",
        HOME: "index.html"
    }
};

// ================ متغيرات التتبع ================
let autoCheckInterval;
let lastCheckTime = 0;
const CHECK_INTERVAL = 30000; // 30 ثانية بين كل تحقق

// ================ وظائف التنقل ================
function goToLicense() {
    stopAutoCheck();
    window.location.href = API_CONFIG.PAGES.LICENSE;
}

function goToPricing() {
    stopAutoCheck();
    window.location.href = API_CONFIG.PAGES.PRICING;
}

function goToHome() {
    stopAutoCheck();
    window.location.href = API_CONFIG.PAGES.HOME;
}

// ================ وظائف التحديث التلقائي ================
function stopAutoCheck() {
    if (autoCheckInterval) {
        clearInterval(autoCheckInterval);
        autoCheckInterval = null;
    }
    const infoDiv = document.getElementById('autoCheckInfo');
    if (infoDiv) infoDiv.classList.remove('show');
}

function startAutoCheck() {
    // التحقق الأولي
    autoVerifyLicense();
    
    // إعداد تحديث دوري كل 30 ثانية
    autoCheckInterval = setInterval(() => {
        autoVerifyLicense();
    }, CHECK_INTERVAL);
    
    // إظهار معلومات التحديث
    const infoDiv = document.getElementById('autoCheckInfo');
    if (infoDiv) infoDiv.classList.add('show');
}

// ================ وظائف عرض المعلومات ================
function loadLicenseInfo() {
    const savedCode = localStorage.getItem('licenseCode');
    const savedData = localStorage.getItem('licenseData');
    
    if (savedCode && savedData) {
        try {
            const licenseData = JSON.parse(savedData);
            displayLicenseInfo(licenseData);
        } catch (e) {
            console.error("خطأ في قراءة بيانات الكود:", e);
        }
    }
}

function displayLicenseInfo(data) {
    const licenseInfoDiv = document.getElementById('licenseInfo');
    const licenseCodeDisplay = document.getElementById('licenseCodeDisplay');
    const licenseStatusDisplay = document.getElementById('licenseStatusDisplay');
    const licenseUserName = document.getElementById('licenseUserName');
    const licenseDaysLeft = document.getElementById('licenseDaysLeft');
    
    if (!licenseInfoDiv || !licenseCodeDisplay) return;
    
    // عرض معلومات الكود
    if (data.licenseCode || data.subscriptionCode) {
        licenseCodeDisplay.textContent = data.licenseCode || data.subscriptionCode;
        if (licenseUserName) licenseUserName.textContent = data.user || "غير محدد";
        if (licenseDaysLeft) licenseDaysLeft.textContent = `${data.daysRemaining || 0} يوم`;
        
        // تحديث حالة الكود
        if (data.status === "Active" || data.status === "active") {
            licenseStatusDisplay.className = "license-status status-active";
            licenseStatusDisplay.innerHTML = '<i class="fas fa-check-circle"></i> صالح';
        } else {
            licenseStatusDisplay.className = "license-status status-expired";
            licenseStatusDisplay.innerHTML = '<i class="fas fa-exclamation-circle"></i> منتهي';
        }
        
        licenseInfoDiv.classList.add('show');
    }
}

// ================ وظائف التحقق والمصادقة ================
async function autoVerifyLicense() {
    const savedCode = localStorage.getItem('licenseCode');
    const currentTime = Date.now();
    
    // التحقق إذا مر وقت كافي منذ آخر تحقق (لتجنب تكرار الطلبات)
    if (currentTime - lastCheckTime < 10000 && lastCheckTime !== 0) {
        return;
    }
    
    lastCheckTime = currentTime;
    
    if (!savedCode) {
        return;
    }
    
    try {
        // مصادقة الكود مع الخادم
        const response = await fetch(`${API_CONFIG.VERIFY_API}?code=${encodeURIComponent(savedCode)}`);
        const apiData = await response.json();
        
        if (apiData.success && apiData.data) {
            // تحديث البيانات المحلية
            const formattedData = formatLicenseData(apiData, savedCode);
            localStorage.setItem('licenseData', JSON.stringify(formattedData));
            
            // عرض المعلومات المحدثة
            displayLicenseInfo(formattedData);
            
            // التحقق إذا كان الكود غير مفعل
            if (!(formattedData.status === "Active" || formattedData.status === "active")) {
                showMessage("كود الاشتراك منتهي الصلاحية، سيتم توجيهك لصفحة التجديد", "error");
                setTimeout(() => {
                    goToPricing();
                }, 3000);
                stopAutoCheck();
            }
        } else {
            // إذا فشل التحقق أو الكود غير موجود
            showMessage("فشل التحقق من صحة الكود، يرجى التأكد من اتصالك بالإنترنت", "error");
        }
    } catch (err) {
        console.error("خطأ في المصادقة التلقائية:", err);
    }
}

// ================ وظيفة للمصادقة على الكود الحالي (يدوي) ================
async function verifyLicense() {
    const savedCode = localStorage.getItem('licenseCode');
    const savedData = localStorage.getItem('licenseData');
    
    if (!savedCode) {
        showMessage("لا يوجد كود محفوظ!", "error");
        return;
    }
    
    const messageDiv = document.getElementById("message");
    if (messageDiv) messageDiv.style.display = 'none';
    
    // عرض حالة التحميل
    const btn = document.querySelector('.btn.btn-secondary');
    if (!btn) return;
    
    const originalBtnHtml = btn.innerHTML;
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>جاري المصادقة...</span>';
    btn.disabled = true;
    
    try {
        // مصادقة الكود مع الخادم
        const response = await fetch(`${API_CONFIG.VERIFY_API}?code=${encodeURIComponent(savedCode)}`);
        const apiData = await response.json();
        
        if (apiData.success && apiData.data) {
            // تحديث البيانات المحلية
            const formattedData = formatLicenseData(apiData, savedCode);
            localStorage.setItem('licenseData', JSON.stringify(formattedData));
            
            // عرض المعلومات المحدثة
            displayLicenseInfo(formattedData);
            
            // عرض رسالة النجاح
            if (formattedData.status === "Active" || formattedData.status === "active") {
                showMessage(`✅ تمت المصادقة بنجاح! الكود صالح. الأيام المتبقية: ${formattedData.daysRemaining || 0} يوم`, "success");
            } else {
                showMessage("⚠️ الكود منتهي الصلاحية. سيتم توجيهك لصفحة التجديد.", "error");
                setTimeout(() => {
                    goToPricing();
                }, 3000);
            }
        } else {
            showMessage("❌ فشل المصادقة. الكود غير موجود أو غير صالح.", "error");
        }
    } catch (err) {
        showMessage("❌ حدث خطأ في الاتصال بالخادم.", "error");
        console.error(err);
    } finally {
        // إعادة الزر إلى حالته الأصلية
        btn.innerHTML = originalBtnHtml;
        btn.disabled = false;
    }
}

// ================ دالة تحويل بيانات الـ API ================
function formatLicenseData(apiData, code) {
    if (apiData.success && apiData.data) {
        const data = apiData.data;
        
        // تحويل تاريخ البداية إلى صيغة مقروءة
        let startDate = "غير محدد";
        if (data["تاريخ البدايه"]) {
            const date = new Date(data["تاريخ البدايه"]);
            startDate = date.toLocaleDateString('ar-SA');
        }
        
        // حساب تاريخ الانتهاء
        let endDate = "غير محدد";
        if (data["تاريخ البدايه"] && data["مده التفعيل "]) {
            const date = new Date(data["تاريخ البدايه"]);
            date.setDate(date.getDate() + parseInt(data["مده التفعيل "]));
            endDate = date.toLocaleDateString('ar-SA');
        }
        
        // تحديد الحالة بناءً على الأيام المتبقية
        let status = data["Status"] || "Inactive";
        const daysRemaining = parseInt(data["عدد الايام اللي ناقصه"]) || 0;
        
        if (status === "Active" && daysRemaining <= 0) {
            status = "Expired";
        }
        
        return {
            success: true,
            status: status,
            user: data["User"] || "غير محدد",
            licenseCode: data["الكود "] || code,
            daysRemaining: daysRemaining,
            duration: parseInt(data["مده التفعيل "]) || 0,
            startDate: startDate,
            endDate: endDate,
            subscriptionCode: data["الكود "] || code,
            rawData: data
        };
    }
    
    return {
        success: false,
        status: "not_found",
        licenseCode: code
    };
}

// ================ وظيفة تسجيل الدخول الرئيسية ================
async function signIn() {
    const username = document.getElementById("username");
    const password = document.getElementById("password");
    
    if (!username || !password) {
        showMessage("عناصر الإدخال غير موجودة في الصفحة", "error");
        return;
    }
    
    const usernameValue = username.value.trim();
    const passwordValue = password.value.trim();
    const messageDiv = document.getElementById("message");
    
    // إخفاء أي رسالة سابقة
    if (messageDiv) messageDiv.style.display = 'none';
    
    if (!usernameValue || !passwordValue) {
        showMessage("الرجاء إدخال اسم المستخدم وكلمة المرور", "error");
        return;
    }
    
    // التحقق من أن هناك كود محفوظ
    const savedCode = localStorage.getItem('licenseCode');
    if (!savedCode) {
        showMessage("الرجاء إدخال كود ترخيص صالح أولاً", "error");
        setTimeout(() => {
            goToLicense();
        }, 2000);
        return;
    }
    
    // التحقق من أن الكود صالح
    const savedData = localStorage.getItem('licenseData');
    if (savedData) {
        try {
            const licenseData = JSON.parse(savedData);
            if (!(licenseData.status === "Active" || licenseData.status === "active")) {
                showMessage("كود الترخيص غير صالح. سيتم توجيهك لصفحة التجديد.", "error");
                setTimeout(() => {
                    goToPricing();
                }, 3000);
                return;
            }
        } catch (e) {
            console.error("خطأ في قراءة بيانات الكود:", e);
        }
    }
    
    // التحقق من بيانات الدخول
    const validCredentials = checkCredentials(usernameValue, passwordValue);
    
    if (validCredentials) {
        // عرض حالة التحميل
        const btn = document.querySelector('.btn:not(.btn-secondary):not(.btn-tertiary)');
        if (!btn) return;
        
        const originalBtnHtml = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>جاري تسجيل الدخول...</span>';
        btn.disabled = true;
        
        try {
            // التحقق النهائي من حالة الكود قبل الدخول
            await autoVerifyLicense();
            
            // التحقق مرة أخرى بعد التحديث
            const updatedData = localStorage.getItem('licenseData');
            if (updatedData) {
                const licenseData = JSON.parse(updatedData);
                if (!(licenseData.status === "Active" || licenseData.status === "active")) {
                    showMessage("كود الترخيص غير صالح. سيتم توجيهك لصفحة التجديد.", "error");
                    setTimeout(() => {
                        goToPricing();
                    }, 3000);
                    
                    // إعادة الزر إلى حالته الأصلية
                    btn.innerHTML = originalBtnHtml;
                    btn.disabled = false;
                    return;
                }
            }
            
            // حفظ سجل الدخول في Google Sheets
            await saveLoginRecord(usernameValue, savedCode);
            
            // إيقاف التحديث التلقائي
            stopAutoCheck();
            
            // الانتقال إلى الصفحة الرئيسية بعد تأخير قصير
            setTimeout(() => {
                window.location.href = API_CONFIG.PAGES.HOME;
            }, 1500);
            
        } catch (error) {
            showMessage("حدث خطأ أثناء حفظ البيانات: " + error.message, "error");
            
            // إعادة الزر إلى حالته الأصلية
            btn.innerHTML = originalBtnHtml;
            btn.disabled = false;
        }
    } else {
        showMessage("اسم المستخدم أو كلمة المرور غير صحيحة", "error");
    }
}

// ================ دالة للتحقق من بيانات الدخول ================
function checkCredentials(username, password) {
    const savedCode = localStorage.getItem('licenseCode');
    const savedData = localStorage.getItem('licenseData');
    
    if (!savedCode) return false;
    
    if (savedData) {
        try {
            const licenseData = JSON.parse(savedData);
            return licenseData.status === "Active" || licenseData.status === "active";
        } catch (e) {
            return false;
        }
    }
    
    return username && password && username.length >= 3 && password.length >= 3;
}

// ================ دالة لحفظ سجل الدخول ================
async function saveLoginRecord(username, licenseCode) {
    try {
        const response = await fetch(
            `${API_CONFIG.LOGIN_RECORD_API}?action=saveLogin&username=${encodeURIComponent(username)}&license=${encodeURIComponent(licenseCode)}&timestamp=${new Date().getTime()}`
        );
        const data = await response.json();
        
        if (data.status === "success") {
            showMessage("تم تسجيل الدخول بنجاح! جاري التحويل...", "success");
            return true;
        } else {
            throw new Error(data.message || "فشل في حفظ البيانات");
        }
    } catch (error) {
        console.warn("لم يتم حفظ سجل الدخول:", error);
        showMessage("تم تسجيل الدخول بنجاح! جاري التحويل...", "success");
        return true;
    }
}

// ================ دالة لعرض الرسائل ================
function showMessage(message, type) {
    const messageDiv = document.getElementById("message");
    if (!messageDiv) {
        // إنشاء عنصر الرسالة إذا لم يكن موجودًا
        const newMessageDiv = document.createElement('div');
        newMessageDiv.id = 'message';
        newMessageDiv.className = `message ${type}`;
        newMessageDiv.textContent = message;
        newMessageDiv.style.display = 'block';
        
        // إدراجه بعد قسم معلومات الكود أو قبل حقول الإدخال
        const licenseInfo = document.getElementById('licenseInfo');
        const formGroup = document.querySelector('.form-group');
        
        if (licenseInfo) {
            licenseInfo.parentNode.insertBefore(newMessageDiv, licenseInfo.nextSibling);
        } else if (formGroup) {
            formGroup.parentNode.insertBefore(newMessageDiv, formGroup);
        } else {
            document.querySelector('.card').insertBefore(newMessageDiv, document.querySelector('.card').firstChild);
        }
        
        // إخفاء الرسالة بعد 3 ثواني
        setTimeout(() => {
            newMessageDiv.style.display = 'none';
        }, 3000);
        return;
    }
    
    messageDiv.textContent = message;
    messageDiv.className = `message ${type}`;
    messageDiv.style.display = 'block';
    
    // إخفاء الرسالة بعد 3 ثواني
    setTimeout(() => {
        messageDiv.style.display = 'none';
    }, 3000);
}

// ================ تهيئة الصفحة ================
function initializePage() {
    // عند تحميل الصفحة، عرض معلومات الكود المحفوظ والتحقق التلقائي
    loadLicenseInfo();
    
    // التحقق من وجود كود محفوظ
    const savedCode = localStorage.getItem('licenseCode');
    if (savedCode) {
        // بدء التحديث التلقائي
        startAutoCheck();
    } else {
        // إذا لم يكن هناك كود، الذهاب لصفحة إدخال الكود
        showMessage("لا يوجد كود ترخيص، يرجى إدخال كود أولاً", "error");
        setTimeout(() => {
            goToLicense();
        }, 2000);
    }
    
    // تركيز على حقل اسم المستخدم
    const usernameInput = document.getElementById("username");
    if (usernameInput) usernameInput.focus();
    
    // إضافة حدث الضغط على Enter لتسجيل الدخول
    const passwordInput = document.getElementById("password");
    if (passwordInput) {
        passwordInput.addEventListener("keypress", function(event) {
            if (event.key === "Enter") {
                event.preventDefault();
                signIn();
            }
        });
    }
}

// ================ تشغيل التهيئة عند تحميل الصفحة ================
document.addEventListener("DOMContentLoaded", initializePage);

// ================ تصدير الوظائف للاستخدام العالمي ================
window.authModule = {
    signIn,
    verifyLicense,
    goToLicense,
    goToPricing,
    goToHome,
    loadLicenseInfo,
    displayLicenseInfo,
    showMessage,
    formatLicenseData,
    checkCredentials,
    saveLoginRecord
};