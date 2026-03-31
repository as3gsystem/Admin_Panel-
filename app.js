// 1. Firebase Initialization (Compat v9/v10)
const firebaseConfig = {
    apiKey: "AIzaSyBnIZDQnee_Zt2q23aOvkqlK94Do9VENZ0",
    authDomain: "code-d2d3c.firebaseapp.com",
    projectId: "code-d2d3c",
    storageBucket: "code-d2d3c.firebasestorage.app",
    messagingSenderId: "760981433572",
    appId: "1:760981433572:web:c3af53fcc3e4f2e29dd0f1"
};

const qrFirebaseConfig = {
    apiKey: "AIzaSyBYnje2YLbHsOueAEDxctFHUNT0jUcmHrs",
    authDomain: "restaurants-8ef8a.firebaseapp.com",
    projectId: "restaurants-8ef8a",
    storageBucket: "restaurants-8ef8a.firebasestorage.app",
    messagingSenderId: "316393844904",
    appId: "1:316393844904:web:519ae4a98a195d6228529d"
};

// Main System DB
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();

// QR Menu DB
const qrApp = firebase.initializeApp(qrFirebaseConfig, 'qrMenu');
const qrDb = qrApp.firestore();
const qrAuth = qrApp.auth();

// 2. Global State
let activeTab = 'main'; // 'main' or 'qr'
let mainCodes = [];
let qrCodes = [];
let devName = '';

// 3. UI Elements
const ui = {
    loginScreen: document.getElementById('login-screen'),
    dashboardScreen: document.getElementById('dashboard-screen'),
    btnLogin: document.getElementById('btn-login'),
    emailInput: document.getElementById('login-email'),
    passwordInput: document.getElementById('login-password'),
    btnLogout: document.getElementById('btn-logout'),
    userGreeting: document.getElementById('user-greeting'),
    tabs: document.querySelectorAll('.tab-btn'),
    tableBody: document.getElementById('table-body'),
    btnCreate: document.getElementById('btn-create'),
    btnRandomCode: document.getElementById('btn-random-code'),
    btnExport: document.getElementById('btn-export'),
    btnRefresh: document.getElementById('btn-refresh'),
    searchInput: document.getElementById('search-input'),
    filterSelect: document.getElementById('filter-select'),
    tenantModal: document.getElementById('tenant-modal'),
    modalBody: document.getElementById('modal-body-content'),
    devCheckboxContainer: document.getElementById('dev-checkbox-container'),
    newIsWebAdmin: document.getElementById('new-is-web-admin'),
    newCustomerName: document.getElementById('new-customer-name'),
    newPlaceName: document.getElementById('new-place-name'),
    newPhone: document.getElementById('new-phone')
};

// 4. Toast System
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerText = message;
    container.appendChild(toast);
    setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
}

// 5. Auth Logic
function checkSession() {
    const session = localStorage.getItem('as3g_dev_session');
    if (session) {
        devName = JSON.parse(session).name;
        showDashboard();
    } else {
        showLogin();
    }
}

async function handleLogin() {
    const email = ui.emailInput.value.trim();
    const password = ui.passwordInput.value.trim();

    if (!email || !password) return showToast('يرجى إدخال البيانات', 'error');

    ui.btnLogin.disabled = true;
    ui.btnLogin.innerText = 'جاري التحقق...';

    try {
        const fullEmail = email.includes('@') ? email : `${email}@as3g.com`;
        const userCredential = await qrAuth.signInWithEmailAndPassword(fullEmail, password);
        const name = userCredential.user.displayName || userCredential.user.email.split('@')[0];

        localStorage.setItem('as3g_dev_session', JSON.stringify({ name, loginTime: new Date().toISOString() }));
        devName = name;
        showToast('🔓 ترحيب بك في لوحة القيادة', 'success');
        showDashboard();
    } catch (e) {
        showToast('❌ خطأ في الإیميل أو الباسوورد!', 'error');
    }

    ui.btnLogin.disabled = false;
    ui.btnLogin.innerText = 'تسجيل الدخول المركزي';
}

function handleLogout() {
    localStorage.removeItem('as3g_dev_session');
    qrAuth.signOut();
    showLogin();
}

function showLogin() {
    ui.dashboardScreen.classList.remove('active');
    ui.loginScreen.classList.add('active');
}

function showDashboard() {
    ui.loginScreen.classList.remove('active');
    ui.dashboardScreen.classList.add('active');
    ui.userGreeting.innerText = `مرحباً: ${devName}`;
    loadData();
}

// 6. Data Loading
async function loadData() {
    ui.tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:30px;">جاري سحب البيانات... ☁️</td></tr>';

    try {
        const [mainSnap, qrSnap] = await Promise.all([
            db.collection("activationCodes").get(),
            qrDb.collection("qrActivationCodes").get()
        ]);

        mainCodes = mainSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        qrCodes = qrSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        renderTable();
    } catch (e) {
        console.error(e);
        showToast('❌ خطأ في استرجاع البيانات', 'error');
    }
}

// 7. Render UI
function renderTable() {
    ui.devCheckboxContainer.style.display = activeTab === 'main' || activeTab === 'web' ? 'block' : 'none';
    if (activeTab === 'web' && ui.newIsWebAdmin) ui.newIsWebAdmin.checked = true;

    const codes = activeTab === 'qr' ? qrCodes : mainCodes;
    const searchTerm = ui.searchInput.value.toLowerCase();
    const filterStatus = ui.filterSelect.value;

    const filtered = codes.filter(c => {
        // Filter by tab type
        if (activeTab === 'web' && !c.isWebAdminActive) return false;
        // In main tab, we might want to exclude web-only or show all. User asked for a "list of web licenses"
        // so main should probably show 'POS' primarily, but it's okay to show both.
        // If we want web tab to be EXCLUSIVE:
        if (activeTab === 'main' && c.isWebAdminActive && c.code && (c.code.includes('WEB') || c.code.includes('MGR'))) {
             // Optional: hide web-only from main if they are distinct
        }

        const searchStr = (c.code || '') + ' ' + (c.deviceId || '');
        if (!searchStr.toLowerCase().includes(searchTerm)) return false;

        const isUsed = c.isUsed || c.used;
        const isActive = c.isActive !== false;
        if (filterStatus === 'active') return isActive;
        if (filterStatus === 'inactive') return !isActive;
        if (filterStatus === 'used') return isUsed;
        if (filterStatus === 'unused') return !isUsed;
        return true;
    });

    if (filtered.length === 0) {
        ui.tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:30px; color:#999;">لا يوجد عقود في هذا السجل</td></tr>';
        return;
    }

    ui.tableBody.innerHTML = filtered.map(c => {
        const isUsed = c.isUsed || c.used;
        const isActive = c.isActive !== false;
        const isLifetime = c.isLifetime || c.type === 'lifetime';
        const isDev = c.role === 'developer' || (c.code && c.code.includes('DEV'));

        return `
            <tr style="background: ${isDev ? '#fffde7' : 'white'}; transform: ${isActive ? 'none' : 'opacity(0.8)'}">
                <td class="code-cell" style="color: ${isDev ? '#f57f17' : '#1565c0'}">
                    <div style="font-size: 16px;">${c.code}</div>
                    ${isDev ? '<span style="font-size:11px; background:#ffe082; padding:2px 5px; border-radius:4px;">🛡️ توكيل</span>' : ''}
                    ${c.isWebAdminActive ? '<span style="font-size:11px; background:#e3f2fd; color:#0d47a1; padding:2px 5px; border-radius:4px; margin-right:5px;">🌐 WEB</span>' : ''}
                    <div style="font-size: 11px; color: #666; margin-top: 4px; font-family: sans-serif;">
                        ${c.customerName ? `👤 ${c.customerName}` : ''} 
                        ${c.placeName ? `🏪 ${c.placeName}` : ''} 
                        ${c.phoneNumber ? `📞 ${c.phoneNumber}` : ''}
                    </div>
                    <button onclick="copyToClipboard('${c.code}')" style="background:none; border:none; cursor:pointer;" title="نسخ">📋</button>
                </td>
                <td>${isLifetime ? '♾️ مفتوح' : c.durationDays + ' يوم'}</td>
                <td>
                    ${isUsed
                ? `<div style="color:#d32f2f; font-weight:bold; font-size:12px;">أونلاين 🌐<br><span style="color:#888; font-weight:normal;">${c.deviceId ? c.deviceId.substring(0, 10) : ''}</span></div>`
                : `<span style="background:#e8f5e9; color:#2e7d32; padding:3px 8px; border-radius:4px; font-weight:bold;">جديد במפصنع</span>`}
                </td>
                <td>
                    <span style="padding: 5px 10px; border-radius: 20px; font-size: 12px; font-weight: bold; background: ${isActive ? '#e8f5e9' : '#ffebee'}; color: ${isActive ? '#2e7d32' : '#c62828'};">
                        ${isActive ? '✅ متصل' : '🚫 محظور'}
                    </span>
                </td>
                <td style="text-align:center;">
                    <div style="display:flex; flex-direction:column; gap:5px; align-items:center;">
                        <div style="display:flex; gap:5px;">
                            <button onclick="extendCode('${c.id}', ${c.durationDays || 365})" class="btn-success" style="padding: 4px 8px; font-size:11px;" title="تمديد الأيام">⏳ تمديد</button>
                            ${isUsed ? `<button onclick="unlinkDevice('${c.id}')" class="btn-primary" style="padding: 4px 8px; font-size:11px;" title="فك ارتباط الجهاز">🔓 فك العَقد</button>` : ''}
                        </div>
                        <div style="display:flex; gap:5px;">
                            ${(activeTab === 'main' && isActive) ? `<button onclick="openTenantModal('${c.code}')" class="btn-secondary" style="padding: 4px 8px; font-size:11px;">إشراف ⚙️</button>` : ''}
                            <button onclick="toggleCodeStatus('${c.id}', ${isActive})" class="btn-${isActive ? 'secondary' : 'success'}" style="padding: 4px 8px; font-size:11px; background:${isActive ? '#ff9800' : ''};">
                                ${isActive ? 'إيقاف قسري' : 'إعادة التفعيل'}
                            </button>
                            <button onclick="deleteCode('${c.id}')" class="btn-danger" style="padding: 4px 8px; font-size:11px;">حذف</button>
                        </div>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

// 8. Actions
function generateRandom() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let r1 = '', r2 = '';
    for (let i = 0; i < 4; i++) r1 += chars.charAt(Math.floor(Math.random() * chars.length));
    for (let i = 0; i < 4; i++) r2 += chars.charAt(Math.floor(Math.random() * chars.length));
    
    let prefix = 'AS3G';
    if (activeTab === 'qr') prefix = 'QR-MN';
    if (activeTab === 'web') prefix = 'WEB-MGR';
    
    document.getElementById('new-code').value = `${prefix}-${r1}-${r2}`;
}

async function createCodes() {
    const batch = parseInt(document.getElementById('new-batch').value) || 1;
    let customCode = document.getElementById('new-code').value.trim();
    const durationDays = parseInt(document.getElementById('new-duration').value) || 365;
    const type = document.getElementById('new-type').value;
    const isDev = document.getElementById('new-is-dev')?.checked;
    const isWebAdmin = ui.newIsWebAdmin?.checked;
    
    const customerName = ui.newCustomerName?.value.trim() || '';
    const placeName = ui.newPlaceName?.value.trim() || '';
    const phoneNumber = ui.newPhone?.value.trim() || '';

    if (batch < 1) return;
    ui.btnCreate.disabled = true;
    ui.btnCreate.innerText = 'جاري التوليد... ⏳';

    let successCount = 0;
    const collectionRef = activeTab === 'main' ? db.collection("activationCodes") : qrDb.collection("qrActivationCodes");

    for (let i = 0; i < batch; i++) {
        let codeString = customCode;
        if (batch > 1 || !customCode) {
            let prefix = 'AS3G';
            if (activeTab === 'qr') prefix = 'QR-MN';
            if (activeTab === 'web') prefix = 'WEB-MGR';
            if (activeTab === 'main' && isDev) prefix = 'AS3G-DEV';
            
            const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
            let r1 = '', r2 = '';
            for (let i = 0; i < 4; i++) r1 += chars.charAt(Math.floor(Math.random() * chars.length));
            for (let i = 0; i < 4; i++) r2 += chars.charAt(Math.floor(Math.random() * chars.length));
            codeString = `${prefix}-${r1}-${r2}`;
        } else if (activeTab === 'main' && isDev && !codeString.includes('DEV')) {
            codeString = 'DEV-' + codeString;
        }

        const codeData = {
            code: codeString,
            durationDays,
            type,
            isLifetime: type === 'lifetime',
            isUsed: false,
            used: false,
            isActive: true,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            role: isDev ? 'developer' : 'user',
            isWebAdminActive: isWebAdmin,
            customerName,
            placeName,
            phoneNumber
        };

        try {
            await collectionRef.add(codeData);
            successCount++;
        } catch (e) { console.error(e); }
    }

    showToast(`✅ تم إنشاء ${successCount} رخصة بنجاح`, 'success');
    document.getElementById('new-code').value = '';
    document.getElementById('new-batch').value = 1;
    if (ui.newCustomerName) ui.newCustomerName.value = '';
    if (ui.newPlaceName) ui.newPlaceName.value = '';
    if (ui.newPhone) ui.newPhone.value = '';

    ui.btnCreate.disabled = false;
    ui.btnCreate.innerText = 'توليد الرخص 🚀';
    loadData();
}

async function toggleCodeStatus(id, currentStatus) {
    if (!currentStatus || confirm('⚠️ تعطيل الكود سيؤدي لإيقاف المطعم الذي يمتلكه فور إتصاله بالإنترنت. استمرار؟')) {
        const isMainOrWeb = activeTab === 'main' || activeTab === 'web';
        const ref = isMainOrWeb ? db.collection("activationCodes").doc(id) : qrDb.collection("qrActivationCodes").doc(id);
        
        try {
            // Get code string for kill-switch
            const doc = await ref.get();
            const codeString = doc.data()?.code;

            // Update license status
            await ref.update({ isActive: !currentStatus });

            // Global Kill-Switch (Sync with Tenant)
            if (codeString) {
                const codeData = doc.data() || {};
                const deviceId = codeData.deviceId || codeData.linkedDeviceId; // Support both field names
                const linkedTenant = codeData.linkedTenantCode;
                const isActive = !currentStatus;

                const updateData = {
                    isWebAdminActive: isActive,
                    posActive: isActive
                };

                // Add QR deactivation if it's a QR code
                if (!isMainOrWeb) {
                    updateData.qrMenuActivated = isActive;
                }

                // Strategy A: Linked Tenant Code (The new reliable way)
                if (linkedTenant) {
                    await qrDb.collection("tenants").doc(linkedTenant).update(updateData).catch(() => {});
                }

                // Strategy B: Search by activation code in settings (For legacy or same-code tenants)
                try {
                    const tenantsRef = qrDb.collection("tenants");
                    
                    // Search for web admin match
                    const webMatch = await tenantsRef.where("settings.webAdminActivationCode", "==", codeString).get();
                    webMatch.forEach(tDoc => tDoc.ref.update(updateData));

                    // Search for QR match
                    const qrMatch = await tenantsRef.where("settings.qrMenuActivationCode", "==", codeString).get();
                    qrMatch.forEach(tDoc => tDoc.ref.update(updateData));
                    
                    // Legacy check (some stored outside settings)
                    const legacyMatch = await tenantsRef.where("activeCode", "==", codeString).get();
                    legacyMatch.forEach(tDoc => tDoc.ref.update(updateData));
                } catch (err) { console.warn("Code search failed:", err); }

                // Strategy C: Fallback by Device ID (Fingerprint match)
                if (deviceId) {
                    try {
                        const tenantSnap = await qrDb.collection("tenants").where("deviceId", "==", deviceId).get();
                        tenantSnap.forEach(tDoc => tDoc.ref.update(updateData));
                    } catch (err) { console.warn("DeviceID search failed:", err); }
                }
            }

            showToast(currentStatus ? '⛔ تم إبطال التفعيل' : '✅ تم الاستعادة', 'success');
            loadData();
        } catch (e) {
            console.error(e);
            showToast('❌ فشل تحديث الحالة', 'error');
        }
    }
}

async function deleteCode(id) {
    if (confirm('🚨 حذف الكود نهائياً؟ إجراء لا رجوع فيه.')) {
        const isMainOrWeb = activeTab === 'main' || activeTab === 'web';
        const ref = isMainOrWeb ? db.collection("activationCodes").doc(id) : qrDb.collection("qrActivationCodes").doc(id);
        await ref.delete();
        showToast('🗑️ تم الحذف الدائم', 'success');
        loadData();
    }
}

// 9. Remote Commands Modal
let currentSelectedTenant = null;

async function openTenantModal(code) {
    currentSelectedTenant = code;
    ui.tenantModal.style.display = 'flex';
    ui.modalBody.innerHTML = '<div style="text-align:center; padding: 50px;">جاري استدعاء البيانات المشفرة لـ ' + code + '... 🔓</div>';

    try {
        const docSnap = await qrDb.collection("tenants").doc(code).get();
        if (docSnap.exists) {
            renderTenantModal(docSnap.data());
        } else {
            ui.modalBody.innerHTML = `
                <div style="text-align:center; padding: 50px; background:#fff3e0; color:#e65100; border-radius:12px; border:2px dashed #ffb74d;">
                    <div style="font-size:40px; margin-bottom:15px;">📡</div>
                    <h3>لم يتم رصد أي اتصال من هذا الفرع</h3>
                    <p>المطعم لم يتصل بالشبكة حتى الأون لتسجيل نسخته السحابية.</p>
                </div>
            `;
        }
    } catch (e) {
        console.error("Firebase Details:", e);
        ui.modalBody.innerHTML = `
            <div style="text-align:center; padding: 50px; background:#ffebee; color:#c62828;">
                <h3>خطأ في جلب البيانات</h3>
                <p dir="ltr" style="font-family:monospace;">${e.message}</p>
                <p style="font-size: 13px; color: #555;">إذا كانت رسالة Error تتعلق بالصلاحيات (Permissions)، فقم بوضع أكواد الحماية المرسلة لك سابقاً في قائمة الـ Rules بفايربيز.</p>
            </div>
        `;
    }
}

function renderTenantModal(data) {
    // Save to window variable for easy JSON download
    window.lastTenantData = data;

    let usersHTML = (data.users || []).map(u => `
        <tr style="border-bottom: 1px solid #eee;">
            <td style="padding:15px; font-weight:bold;">${u.name}</td>
            <td style="padding:15px; color:#1976d2; font-family:monospace;">${u.username}</td>
            <td style="padding:15px; color:#d32f2f; font-weight:bold; background:#ffebee;">${u.password}</td>
            <td style="padding:15px;">${u.role === 'admin' ? '👑 Admin' : '👤 Cashier'}</td>
            <td style="padding:15px;">
                <div style="display:flex; gap:8px;">
                    <input type="text" id="reset-input-${u.id}" placeholder="New pass..." style="width:120px; padding:6px; border:1px solid #ccc; border-radius:4px;">
                    <button onclick="pushPasswordReset('${currentSelectedTenant}', '${u.id}')" class="btn-danger" style="padding:6px 10px;">إجبار 🔥</button>
                </div>
            </td>
        </tr>
    `).join('');

    ui.modalBody.innerHTML = `
        <div style="background: #f5f5f5; padding: 15px; border-radius: 8px; margin-bottom: 20px; font-family: monospace; font-size: 18px; text-align: center; border: 1px solid #ddd;">
            اتصال آمن بـ: <strong style="color: #1a237e">${currentSelectedTenant}</strong>
        </div>
        
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 30px;">
            <div style="background: #e3f2fd; padding: 20px; border-radius: 10px; border-right: 4px solid #2196f3;">
                <div style="color: #1565c0; font-size: 13px; font-weight: bold; margin-bottom: 5px;">الفرع المحلي المتصل</div>
                <div style="font-size: 22px; font-weight: bold; color: #0d47a1;">${data.storeName || 'وحدة غير مُسماة'}</div>
            </div>
            <div style="background: #e8f5e9; padding: 20px; border-radius: 10px; border-right: 4px solid #4caf50;">
                <div style="color: #2e7d32; font-size: 13px; font-weight: bold; margin-bottom: 5px;">أخر مزامنة سحابية</div>
                <div style="font-size: 18px; font-weight: bold; color: #1b5e20;">${new Date(data.lastSync).toLocaleString('ar-EG')}</div>
            </div>
        </div>

        <!-- أزرار الأوامر القسرية المتطورة -->
        <h3 style="margin: 0 0 10px 0; color: #d32f2f;">⚡ أوامر قسرية سريعة (تعمل أونلاين فوراً)</h3>
        <div style="display: flex; gap: 10px; background: #ffebee; padding: 15px; border-radius: 8px; margin-bottom: 25px; border: 1px dashed #ef5350;">
            <button onclick="pushRemoteCommand('FORCE_CLOSE')" class="btn-danger" style="flex:1;">إغلاق برنامج الكاشير فوراً 🚪</button>
            <button onclick="pushRemoteCommand('CLEAR_DATA')" class="btn-danger" style="flex:1; background:#c62828;">مسح قاعدة بيانات المطعم 💥</button>
            <button onclick="pushRemoteCommand('CLEAR_CART')" class="btn-secondary" style="flex:1; background:#ef6c00;">تفريغ سلة المبيعات المعلقة 🛒</button>
        </div>

        <!-- Web Admin Management Section -->
        <h3 style="margin: 0 0 10px 0; color: #1565c0;">🌐 إدارة لوحة تحكم المالك (Cloud Dashboard)</h3>
        <div style="background: #e3f2fd; padding: 20px; border-radius: 12px; margin-bottom: 30px; border: 2px solid #2196f3; display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
            <div style="display: flex; flex-direction: column; gap: 10px; justify-content: center;">
                <label style="font-weight: bold; color: #0d47a1;">حالة الوصول للوحة الويب:</label>
                <div style="display: flex; align-items: center; gap: 10px;">
                    <button id="btn-toggle-web" onclick="updateWebAdminStatus('${currentSelectedTenant}', ${data.isWebAdminActive !== false})" 
                            class="btn-${data.isWebAdminActive !== false ? 'danger' : 'success'}" 
                            style="padding: 10px 20px; font-weight: bold;">
                        ${data.isWebAdminActive !== false ? '🛑 إيقاف اللوحة' : '✅ تفعيل اللوحة'}
                    </button>
                    <span style="color: ${data.isWebAdminActive !== false ? '#2e7d32' : '#c62828'}; font-weight: bold;">
                        ${data.isWebAdminActive !== false ? 'مفعلة حالياً' : 'معطلة'}
                    </span>
                </div>
            </div>
            <div style="display: flex; flex-direction: column; gap: 10px;">
                <label style="font-weight: bold; color: #0d47a1;">تاريخ انتهاء صلاحية اللوحة:</label>
                <div style="display: flex; gap: 10px;">
                    <input type="date" id="web-expiry-date" value="${data.webAdminExpiry || ''}" style="flex: 1; padding: 8px; border-radius: 5px; border: 1px solid #ccc;">
                    <button onclick="saveWebAdminExpiry('${currentSelectedTenant}')" class="btn-primary" style="padding: 8px 15px;">حفظ التاريخ</button>
                </div>
                <small style="color: #666;">اتركه فارغاً للصلاحية الدائمة.</small>
            </div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #eee; padding-bottom: 10px; margin-bottom: 20px;">
            <h3 style="margin: 0; color: #1a237e;">🛡️ إدارة الموظفين</h3>
            <button onclick="downloadJSON()" class="btn-success">📥 استخراج نسخة المطعم (JSON)</button>
        </div>

        <table style="width: 100%; border-collapse: collapse; text-align: right; background: white; border: 1px solid #ddd; border-radius: 8px; overflow: hidden;">
            <thead style="background: #f5f5f5;">
                <tr>
                    <th style="padding:15px; border-bottom:2px solid #ddd;">الموظف</th>
                    <th style="padding:15px; border-bottom:2px solid #ddd;">اليوزر</th>
                    <th style="padding:15px; border-bottom:2px solid #ddd;">مفتاح الدخول</th>
                    <th style="padding:15px; border-bottom:2px solid #ddd;">الرتبة</th>
                    <th style="padding:15px; border-bottom:2px solid #ddd;">تغيير عبر السحابة</th>
                </tr>
            </thead>
            <tbody>${usersHTML}</tbody>
        </table>
    `;
}

function closeModal() {
    ui.tenantModal.style.display = 'none';
    currentSelectedTenant = null;
    window.lastTenantData = null;
}

async function pushPasswordReset(companyCode, userId) {
    const input = document.getElementById(`reset-input-${userId}`);
    const newPass = input.value.trim();
    if (!newPass) return showToast('اكتب الباسوورد الجديد أولاً', 'error');

    if (confirm('سيتم تغيير الباسوورد في الكاشير فور اتصاله بالإنترنت. متأكد؟')) {
        await db.collection("tenants").doc(companyCode).collection("commands").doc("current").set({
            action: 'RESET_PASSWORD',
            userId: userId,
            newPassword: newPass,
            timestamp: new Date().toISOString()
        });
        showToast('📤 تم إرسال الأمر للكاشير بنجاح!', 'success');
        input.value = '';
    }
}

async function pushRemoteCommand(actionType) {
    let confirmMsg = 'هل أنت متأكد من تنفيذ هذا الأمر؟';
    if (actionType === 'CLEAR_DATA') confirmMsg = '🚨 تحذير خطير: سيتم حذف جميع منتجات ومبيعات الكاشير بالكامل ولن يمكن استرجاعها! تأكيد؟';
    if (actionType === 'FORCE_CLOSE') confirmMsg = 'سيتم إغلاق نافذة الكاشير على جهاز العميل فوراً. تأكيد؟';
    if (actionType === 'CLEAR_CART') confirmMsg = 'سيتم تفريغ السلة المعلقة في جهاز العميل. تأكيد؟';

    if (confirm(confirmMsg)) {
        await db.collection("tenants").doc(currentSelectedTenant).collection("commands").doc("current").set({
            action: actionType,
            timestamp: new Date().toISOString()
        });
        showToast('📤 تم إطلاق الأمر بنجاح (سيتلقاه الكاشير خلال 5 ثوانٍ إذا كان متصلاً)!', 'success');
    }
}

async function updateWebAdminStatus(code, currentStatus) {
    if (confirm(`هل تريد ${currentStatus ? 'إيقاف' : 'تفعيل'} لوحة تحكم الويب لهذا المطعم؟`)) {
        try {
            await db.collection("tenants").doc(code).update({
                isWebAdminActive: !currentStatus
            });
            showToast('✅ تم تحديث حالة لوحة الويب', 'success');
            openTenantModal(code); // Refresh modal
        } catch (e) {
            showToast('❌ خطأ في التحديث', 'error');
        }
    }
}

async function saveWebAdminExpiry(code) {
    const date = document.getElementById('web-expiry-date').value;
    try {
        await db.collection("tenants").doc(code).update({
            webAdminExpiry: date || null
        });
        showToast('✅ تم تحديث تاريخ انتهاء لوحة الويب', 'success');
        openTenantModal(code); // Refresh modal
    } catch (e) {
        showToast('❌ خطأ في تحديث التاريخ', 'error');
    }
}

// 10. Advanced Code Management (Unlink / Extend)
async function extendCode(id, currentDuration) {
    const extraDays = prompt("كم عدد الأيام المراد إضافتها؟", "30");
    if (extraDays !== null && !isNaN(parseInt(extraDays))) {
        const days = parseInt(extraDays);
        if (days > 0) {
            const isMainOrWeb = activeTab === 'main' || activeTab === 'web';
            const ref = isMainOrWeb ? db.collection("activationCodes").doc(id) : qrDb.collection("qrActivationCodes").doc(id);
            await ref.update({ durationDays: currentDuration + days });
            showToast(`✅ تم تمديد الصلاحية ${days} يوماً بنجاح`, 'success');
            loadData();
        }
    }
}

async function unlinkDevice(id) {
    if (confirm("🔓 هل أنت متأكد من فك ارتباط الجهاز؟ ستصبح الرخصة كأنها جديدة تقبل التفعيل على جهاز آخر.")) {
        const isMainOrWeb = activeTab === 'main' || activeTab === 'web';
        const ref = isMainOrWeb ? db.collection("activationCodes").doc(id) : qrDb.collection("qrActivationCodes").doc(id);
        
        try {
            // Get code string
            const doc = await ref.get();
            const codeString = doc.data()?.code;

            // Unlink
            await ref.update({
                isUsed: false,
                used: false,
                deviceId: null,
                usedAt: null
            });

            // Kill features for old tenant
            if (codeString) {
                const codeData = doc.data() || {};
                const deviceId = codeData.deviceId;
                const linkedTenant = codeData.linkedTenantCode;
                
                const killData = {
                    isWebAdminActive: false,
                    posActive: false
                };

                // 1. Direct
                await qrDb.collection("tenants").doc(codeString).update(killData).catch(() => {});

                // 2. Linked
                if (linkedTenant && linkedTenant !== codeString) {
                    await qrDb.collection("tenants").doc(linkedTenant).update(killData).catch(() => {});
                }

                // 3. Fallback
                if (deviceId) {
                    try {
                        const tenantSnap = await qrDb.collection("tenants").where("deviceId", "==", deviceId).get();
                        tenantSnap.forEach(async (tDoc) => {
                            await tDoc.ref.update(killData);
                        });
                    } catch (err) { console.warn("Fallback query failed:", err); }
                }
            }

            showToast("✅ تم فك ارتباط الجهاز ونزع صلاحيات السحاب عن الجهاز السابق.", 'success');
            loadData();
        } catch (e) {
            console.error(e);
            showToast('❌ فشل فك الارتباط', 'error');
        }
    }
}

function downloadJSON() {
    if (!window.lastTenantData) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(window.lastTenantData, null, 2));
    const link = document.createElement("a");
    link.href = dataStr;
    link.download = `Backup_${currentSelectedTenant}_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
}

function copyToClipboard(text) {
    navigator.clipboard.writeText(text);
    showToast('📋 تم نسخ الكود', 'success');
}

function exportExcel() {
    const data = activeTab === 'main' ? mainCodes : qrCodes;
    let csv = "data:text/csv;charset=utf-8,\uFEFFCode,Duration,Type,Status,Device ID,Created At\n";
    data.forEach(c => {
        csv += `"${c.code}","${c.durationDays}","${c.type}","${c.isActive !== false ? 'Active' : 'Inactive'}","${c.deviceId || ''}","${c.createdAt ? new Date(c.createdAt.seconds * 1000).toLocaleDateString() : ''}"\n`;
    });
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `Licenses_${activeTab}.csv`;
    link.click();
}

// 10. Event Listeners
ui.btnLogin.addEventListener('click', handleLogin);
ui.btnLogout.addEventListener('click', handleLogout);
ui.btnCreate.addEventListener('click', createCodes);
ui.btnRandomCode.addEventListener('click', generateRandom);
ui.btnExport.addEventListener('click', exportExcel);
ui.btnRefresh.addEventListener('click', loadData);
ui.searchInput.addEventListener('input', renderTable);
ui.filterSelect.addEventListener('change', renderTable);

ui.tabs.forEach(tab => {
    tab.addEventListener('click', (e) => {
        ui.tabs.forEach(t => {
            t.classList.remove('active');
            t.style.background = '#e0e0e0';
            t.style.color = '#555';
        });
        
        const tabKey = e.target.getAttribute('data-tab');
        e.target.classList.add('active');
        activeTab = tabKey;
        
        if (tabKey === 'main') e.target.style.background = 'var(--primary)';
        if (tabKey === 'qr') e.target.style.background = 'var(--secondary)';
        if (tabKey === 'web') e.target.style.background = '#673ab7';
        
        e.target.style.color = 'white';
        renderTable();
    });
});

// Run
checkSession();
