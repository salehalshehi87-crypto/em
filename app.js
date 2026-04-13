// --- Data Constants ---
const ROLES = {
    ADMIN: 'admin',
    SUPERVISOR: 'supervisor',
    EMPLOYEE: 'employee'
};

const MOCK_USERS = [
    {
        id: 1,
        username: 'admin',
        password: '123',
        name: 'المدير العام',
        role: ROLES.ADMIN,
        avatar: 'https://ui-avatars.com/api/?name=Admin&background=0f172a&color=fff'
    },
    {
        id: 2,
        username: 'supervisor',
        password: '123',
        name: 'مشرف القسم',
        role: ROLES.SUPERVISOR,
        supervisorId: 1,
        avatar: 'https://ui-avatars.com/api/?name=Supervisor&background=d97706&color=fff'
    },
    {
        id: 3,
        username: 'emp1',
        password: '123',
        name: 'أحمد محمد',
        role: ROLES.EMPLOYEE,
        supervisorId: 2,
        avatar: 'https://ui-avatars.com/api/?name=Ahmed&background=random'
    },
    {
        id: 4,
        username: 'emp2',
        password: '123',
        name: 'سارة علي',
        role: ROLES.EMPLOYEE,
        supervisorId: 2,
        avatar: 'https://ui-avatars.com/api/?name=Sarah&background=random'
    }
];

const MOCK_TASKS = [];
const MOCK_CERTIFICATES = [];

// --- Server Data Management ---
let isOnline = navigator.onLine;
let serverAvailable = true;
let syncInterval = null;

// Check server availability
async function checkServerAvailability() {
    try {
        const response = await fetch('data.php?action=load&type=users', { timeout: 5000 });
        return response.ok;
    } catch (error) {
        console.warn('Server not available, using local storage fallback');
        return false;
    }
}

// Load data from server or local storage
async function loadDataFromServer() {
    try {
        if (!serverAvailable) {
            return loadDataFromLocalStorage();
        }
        
        const response = await fetch('data.php?action=load-all');
        if (!response.ok) throw new Error('فشل تحميل البيانات من الخادم');
        
        const result = await response.json();
        if (result.success && result.data) {
            return {
                users: result.data.users || MOCK_USERS,
                tasks: result.data.tasks || MOCK_TASKS,
                certificates: result.data.certificates || MOCK_CERTIFICATES
            };
        }
    } catch (error) {
        console.warn('Error loading from server, falling back to local storage:', error);
        serverAvailable = false;
        return loadDataFromLocalStorage();
    }
}

function loadDataFromLocalStorage() {
    return {
        currentUser: JSON.parse(localStorage.getItem('ems_user')) || null,
        users: JSON.parse(localStorage.getItem('ems_users_custom')) || MOCK_USERS,
        tasks: JSON.parse(localStorage.getItem('ems_tasks')) || MOCK_TASKS,
        certificates: JSON.parse(localStorage.getItem('ems_certificates')) || MOCK_CERTIFICATES
    };
}

// Save data to server and local storage
async function saveDataToServer(type, data) {
    // Always save to local storage as backup
    if (type === 'users') {
        localStorage.setItem('ems_users_custom', JSON.stringify(data));
    } else if (type === 'tasks') {
        localStorage.setItem('ems_tasks', JSON.stringify(data));
    } else if (type === 'certificates') {
        localStorage.setItem('ems_certificates', JSON.stringify(data));
    }
    
    // Try to save to server
    if (!serverAvailable) return;
    
    try {
        const response = await fetch(`data.php?action=save&type=${type}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ data: data })
        });
        
        if (!response.ok) throw new Error('فشل حفظ البيانات على الخادم');
        
        const result = await response.json();
        if (result.success) {
            console.log(`تم حفظ ${type} على الخادم`);
        }
    } catch (error) {
        console.warn('Error saving to server:', error);
        serverAvailable = false;
    }
}

// --- State Management ---
let state = {
    currentUser: null,
    users: MOCK_USERS,
    tasks: MOCK_TASKS,
    certificates: MOCK_CERTIFICATES
};

// Initialize state from server
async function initializeState() {
    serverAvailable = await checkServerAvailability();
    const data = await loadDataFromServer();
    state = {
        currentUser: localStorage.getItem('ems_user') ? JSON.parse(localStorage.getItem('ems_user')) : null,
        users: data.users,
        tasks: data.tasks,
        certificates: data.certificates
    };
}

// --- DOM Elements ---
const loginScreen = document.getElementById('login-screen');
const appLayout = document.getElementById('app-layout');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const navItems = document.querySelectorAll('.nav-item[data-view]');
const viewContainer = document.getElementById('view-container');
const pageTitle = document.getElementById('page-title');
const logoutBtn = document.getElementById('logout-btn');

// Admin Modal Elements
const addUserModal = document.getElementById('add-user-modal');
const addUserForm = document.getElementById('add-user-form');
const closeUserModalBtn = document.getElementById('close-user-modal');
const newUserRoleSelect = document.getElementById('new-user-role');
const newUserSupervisorSelect = document.getElementById('new-user-supervisor');

// Certificate Modal Elements
const addCertificateModal = document.getElementById('add-certificate-modal');
const addCertificateForm = document.getElementById('add-certificate-form');
const closeCertModalBtn = document.getElementById('close-cert-modal');
const certFileInput = document.getElementById('cert-file-input');
const fileNameDisplay = document.getElementById('file-name-display');
const fileUploadBox = document.querySelector('.file-upload-box');

// --- Initialization ---
async function init() {
    await initializeState();
    
    if (state.currentUser) {
        showApp();
    } else {
        showLogin();
    }
    
    // Start auto-sync every 5 seconds
    startAutoSync();
}

// Auto-sync function to check for updates from other devices
function startAutoSync() {
    if (syncInterval) clearInterval(syncInterval);
    
    syncInterval = setInterval(async () => {
        if (!serverAvailable || !state.currentUser) return;
        
        try {
            const response = await fetch('data.php?action=load-all', {
                method: 'GET',
                headers: { 'Cache-Control': 'no-cache' }
            });
            
            if (!response.ok) return;
            
            const result = await response.json();
            if (!result.success || !result.data) return;
            
            // Check if data has changed - with better comparison
            const serverData = result.data;
            const serverUsers = JSON.stringify(serverData.users || []);
            const serverTasks = JSON.stringify(serverData.tasks || []);
            const serverCerts = JSON.stringify(serverData.certificates || []);
            
            const localUsers = JSON.stringify(state.users);
            const localTasks = JSON.stringify(state.tasks);
            const localCerts = JSON.stringify(state.certificates);
            
            const usersChanged = serverUsers !== localUsers;
            const tasksChanged = serverTasks !== localTasks;
            const certsChanged = serverCerts !== localCerts;
            
            if (usersChanged || tasksChanged || certsChanged) {
                console.log('🔄 تم اكتشاف تحديثات جديدة من الخادم...');
                
                // Update state with server data
                if (usersChanged) {
                    state.users = serverData.users || state.users;
                    console.log('✓ تم تحديث بيانات المستخدمين');
                }
                if (tasksChanged) {
                    state.tasks = serverData.tasks || state.tasks;
                    console.log('✓ تم تحديث المهام');
                }
                if (certsChanged) {
                    state.certificates = serverData.certificates || state.certificates;
                    console.log('✓ تم تحديث الشهادات');
                }
                
                // Save to local storage as well
                localStorage.setItem('ems_users_custom', JSON.stringify(state.users));
                localStorage.setItem('ems_tasks', JSON.stringify(state.tasks));
                localStorage.setItem('ems_certificates', JSON.stringify(state.certificates));
                
                // Refresh current view
                const activeNav = document.querySelector('.nav-item.active');
                if (activeNav && state.currentUser) {
                    console.log('🔄 جاري تحديث الواجهة...');
                    renderView(activeNav.dataset.view);
                }
            }
        } catch (error) {
            console.warn('⚠️ فشل فحص المزامنة:', error);
            serverAvailable = false;
        }
    }, 3000); // Check every 3 seconds for faster sync
}

// --- Auth Functions ---
loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value.trim();

    const user = state.users.find(u => u.username === username && u.password === password);

    if (user) {
        state.currentUser = user;
        localStorage.setItem('ems_user', JSON.stringify(user));
        loginError.classList.add('hidden');
        showApp();
    } else {
        loginError.classList.remove('hidden');
    }
});

logoutBtn.addEventListener('click', () => {
    state.currentUser = null;
    localStorage.removeItem('ems_user');
    showLogin();
});

function showLogin() {
    loginScreen.classList.remove('hidden');
    appLayout.classList.add('hidden');
    loginForm.reset();
}

function showApp() {
    loginScreen.classList.add('hidden');
    appLayout.classList.remove('hidden');
    updateUserInfo();
    updateSidebarVisibility();
    renderView('dashboard');
}

function updateUserInfo() {
    document.getElementById('user-name').textContent = state.currentUser.name;
    document.getElementById('user-role').textContent = getRoleName(state.currentUser.role);
    document.getElementById('user-avatar').src = state.currentUser.avatar;
}

function getRoleName(role) {
    if (role === ROLES.ADMIN) return 'مدير عام';
    if (role === ROLES.SUPERVISOR) return 'مشرف';
    return 'موظف';
}

function updateSidebarVisibility() {
    const employeesNav = document.getElementById('nav-employees');
    if (state.currentUser.role === ROLES.ADMIN || state.currentUser.role === ROLES.SUPERVISOR) {
        employeesNav.classList.remove('hidden');
    } else {
        employeesNav.classList.add('hidden');
    }
}

// --- Navigation ---
navItems.forEach(item => {
    item.addEventListener('click', () => {
        navItems.forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');
        const viewName = item.dataset.view;
        renderView(viewName);
    });
});

// --- View Rendering ---
function renderView(viewName) {
    viewContainer.innerHTML = '';

    switch (viewName) {
        case 'dashboard':
            pageTitle.textContent = 'لوحة التحكم';
            renderDashboard();
            break;
        case 'tasks':
            pageTitle.textContent = 'المهام اليومية';
            renderTasks();
            break;
        case 'certificates':
            pageTitle.textContent = 'الشهادات والدورات';
            renderCertificates();
            break;
        case 'employees':
            pageTitle.textContent = 'الموظفين';
            renderEmployees();
            break;
        case 'my-profile':
            pageTitle.textContent = 'ملفي الشخصي';
            renderMyProfile();
            break;
    }
}

// --- View Components ---

function renderDashboard() {
    const user = state.currentUser;
    const myTasksCount = state.tasks.filter(t => t.userId === user.id).length;
    const myCertsCount = state.certificates.filter(c => c.userId === user.id).length;

    let stats = '';
    stats += createStatCard('مهامي', myTasksCount, 'fa-list-check', 'primary');
    stats += createStatCard('شهاداتي', myCertsCount, 'fa-certificate', 'warning');

    if (user.role !== ROLES.EMPLOYEE) {
        const teamTasks = getAccessibleTasks().length;
        stats += createStatCard('مهام الفريق', teamTasks, 'fa-users', 'success');
    }

    // Evaluation Badge for Employee
    let evaluationCard = '';
    if (user.role === ROLES.EMPLOYEE && user.evaluation) {
        const evalLabel = getEvaluationLabel(user.evaluation);
        evaluationCard = `
            <div class="card" style="border-right: 5px solid var(--secondary); background: linear-gradient(to left, white, #fffdf5);">
                <div class="card-header">
                    <h3 class="card-title"><i class="fa-solid fa-star" style="color: var(--secondary);"></i> تقييم الأداء</h3>
                </div>
                <div style="font-size: 1.5rem; font-weight: bold; color: var(--primary);">
                    ${evalLabel}
                </div>
                 <div style="font-size: 0.85rem; color: var(--text-muted); margin-top:0.5rem;">
                    تم التقييم بواسطة المشرف المسؤول
                </div>
            </div>
         `;
    }

    viewContainer.innerHTML = `
        <div class="grid-2">
            ${stats}
        </div>
        <div class="mt-4">
             ${evaluationCard}
        </div>
        <div class="card mt-4">
            <div class="card-header">
                <h3 class="card-title">مرحباً بك في النظام</h3>
            </div>
            <p>أهلاً بك يا ${user.name}، يمكنك استخدام القائمة الجانبية للتنقل بين الخدمات.</p>
        </div>
    `;
}

function createStatCard(title, value, icon, color) {
    return `
        <div class="card" style="display: flex; align-items: center; gap: 1.5rem;">
            <div style="background: var(--${color}); width: 60px; height: 60px; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: white; font-size: 1.5rem;">
                <i class="fa-solid ${icon}"></i>
            </div>
            <div>
                <div style="color: var(--text-muted); font-size: 0.9rem;">${title}</div>
                <div style="font-size: 1.5rem; font-weight: 700; color: var(--primary);">${value}</div>
            </div>
        </div>
    `;
}

// --- Tasks Module ---
function renderTasks(userIdFilter = null) {
    const parentContainer = userIdFilter ? document.getElementById('view-container') : viewContainer;

    // Only clear if main view
    if (!userIdFilter) viewContainer.innerHTML = '';

    const headerHtml = `
        <div class="card-header" style="flex-wrap: wrap; gap: 1rem;">
            <h3 class="card-title">سجل المهام</h3>
            <div style="display: flex; gap: 0.5rem; width: 100%; max-width: 600px;">
                <input type="text" id="task-search" class="form-input" placeholder="بحث اسم الموظف..." style="flex:1;">
                <input type="date" id="task-date-from" class="form-input" style="width: auto;">
                <input type="date" id="task-date-to" class="form-input" style="width: auto;">
                <button class="btn btn-secondary" id="btn-print-tasks"><i class="fa-solid fa-print"></i> طباعة</button>
            </div>
             <button id="btn-open-add-task" class="btn btn-primary"><i class="fa-solid fa-plus"></i> إضافة مهمة</button>
        </div>
    `;

    const addFormHtml = `
        <div id="add-task-container" class="hidden" style="margin-bottom: 1rem; border: 2px solid var(--primary); padding: 1rem; border-radius: var(--radius); background: white;">
            <div class="card-header">
                <h4 class="card-title">تفاصيل المهمة</h4>
                <button id="close-add-task" class="btn-plain"><i class="fa-solid fa-times"></i></button>
            </div>
            <form id="add-task-form">
                <input type="hidden" name="id" id="task-id">
                <div class="grid-2">
                    <div class="form-group">
                        <label class="form-label">عنوان المهمة</label>
                        <input type="text" name="title" id="task-title" class="form-input" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">التاريخ</label>
                        <input type="date" name="date" id="task-date" class="form-input" required>
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">التفاصيل</label>
                    <textarea name="description" id="task-description" class="form-input"></textarea>
                </div>
                 <div class="form-group">
                    <label class="form-label">الحالة</label>
                    <select name="status" id="task-status" class="form-select">
                        <option value="pending">قيد الانتظار</option>
                        <option value="in-progress">جاري العمل</option>
                        <option value="completed">مكتملة</option>
                    </select>
                </div>
                <button type="submit" id="btn-save-task" class="btn btn-secondary">حفظ</button>
            </form>
        </div>
    `;

    // Inject HTML
    const content = `<div class="card">${headerHtml}</div>` + addFormHtml + `<div id="tasks-list-container"></div>`;
    if (userIdFilter) {
        // If filtering, we assume we are inside the Profile View, so we append or replace a specific section?
        // Actually, Profile render function calls this? No, Profile render function builds its own HTML.
        // Let's assume this Function is called to Render the Main Task View OR injected.
        // To keep it simple: Profile View will manually build its table. This function is for the MAIN VIEW.
        // BUT the requirements say "search in tasks".
        // Let's handle userIdFilter by returning HTML string if possible? No, event listeners are tricky.
        // We will stick to Main View logic here. Profile View needs its own mini-version or this function needs to be smarter about where it renders.
        // Current refactor: This function renders to `viewContainer`.

    }
    viewContainer.innerHTML = content;

    const updateTasksList = () => {
        const search = document.getElementById('task-search').value.toLowerCase();
        const fromDate = document.getElementById('task-date-from').value;
        const toDate = document.getElementById('task-date-to').value;

        let displayTasks = getAccessibleTasks();
        if (userIdFilter) displayTasks = state.tasks.filter(t => t.userId === userIdFilter);

        displayTasks = displayTasks.filter(t => {
            const taskUser = state.users.find(u => u.id === t.userId);
            const userName = taskUser ? taskUser.name.toLowerCase() : '';
            
            const matchesSearch = t.title.toLowerCase().includes(search) || 
                                  (t.description && t.description.toLowerCase().includes(search)) ||
                                  userName.includes(search);

            let matchesDate = true;
            if (fromDate) matchesDate = matchesDate && t.date >= fromDate;
            if (toDate) matchesDate = matchesDate && t.date <= toDate;
            return matchesSearch && matchesDate;
        });

        document.getElementById('tasks-list-container').innerHTML = createTasksTable(displayTasks, '', true);
    };

    updateTasksList();

    // Events
    document.getElementById('task-search').addEventListener('input', updateTasksList);
    document.getElementById('task-date-from').addEventListener('input', updateTasksList);
    document.getElementById('task-date-to').addEventListener('input', updateTasksList);

    document.getElementById('btn-open-add-task').addEventListener('click', () => document.getElementById('add-task-container').classList.remove('hidden'));
    document.getElementById('close-add-task').addEventListener('click', () => document.getElementById('add-task-container').classList.add('hidden'));

    document.getElementById('btn-print-tasks').addEventListener('click', () => {
        const printContent = document.getElementById('tasks-list-container').innerHTML;

        let employeeHeader = '';
        if (userIdFilter) { // If filtering by user (e.g. in Profile View)
            const user = state.users.find(u => u.id === userIdFilter);
            if (user) employeeHeader = `<h3 style="margin:0.5rem 0;">الموظف: ${user.name}</h3>`;
        } else {
            // If searching by name, maybe we can deduce?
            // For now, only explicit filter shows precise employee header.
            // Or we can check if all displayed tasks belong to one user?
            // Let's stick to userIdFilter which is reliable in Profile View.
        }

        const win = window.open('', '', 'height=700,width=900');
        win.document.write('<html><head><title>تقرير المهام</title>');
        win.document.write('<link rel="stylesheet" href="style.css">');
        win.document.write('<style>body{direction:rtl; padding:2rem; font-family: Cairo, sans-serif;} table{width:100%;border-collapse:collapse; margin-top:1rem;} th,td{border:1px solid #000;padding:8px;text-align:right;} .no-print{display:none;} @media print { .details-col { display: table-cell !important; } .footer { position: fixed; bottom: 0; width: 100%; } }</style>');
        win.document.write('</head><body>');

        // Header
        win.document.write('<div style="text-align:center; margin-bottom:20px;">');
        win.document.write('<img src="شعار السلطنة.png" style="width:100px; height:auto; margin-bottom:10px;">');
        win.document.write('<h2 style="margin:0.5rem 0;">هيئة حماية المستهلك</h2>');
        win.document.write('<h3 style="margin:0.5rem 0;">تقرير المهام اليومية</h3>');
        win.document.write(employeeHeader);
        win.document.write('</div>');

        // Content
        win.document.write(printContent);

        // Footer
        const footerUser = userIdFilter ? state.users.find(u => u.id === userIdFilter) : (state.currentUser.role === 'employee' ? state.currentUser : null);

        if (footerUser) {
            win.document.write(`
                <div style="margin-top: 50px; display: flex; justify-content: space-between; page-break-inside: avoid;">
                    <div style="text-align: right;">
                        <p><strong>اسم الموظف:</strong> ${footerUser.name}</p>
                        <p><strong>التوقيع:</strong> ..............................</p>
                    </div>
                    <div style="text-align: left; margin-left: 2rem;">
                        <p><strong>الاعتماد:</strong> ..............................</p>
                    </div>
                </div>
             `);
        }

        win.document.write('</body></html>');
        win.document.close();
        setTimeout(() => win.print(), 500);
    });

    const form = document.getElementById('add-task-form');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const id = formData.get('id');
        const targetUserId = userIdFilter || state.currentUser.id; // Support adding for others if filter exists

        const taskData = {
            id: id ? Number(id) : Date.now(),
            userId: id ? state.tasks.find(t => t.id == id).userId : Number(targetUserId),
            title: formData.get('title'),
            description: formData.get('description'),
            date: formData.get('date'),
            status: formData.get('status')
        };

        if (id) {
            const index = state.tasks.findIndex(t => t.id == id);
            if (index > -1) state.tasks[index] = taskData;
        } else {
            state.tasks.unshift(taskData);
        }

        await saveData();
        document.getElementById('add-task-container').classList.add('hidden');
        form.reset();
        updateTasksList();
    });
}

function createTasksTable(tasks, title = '', showActions = true) {
    const rows = tasks.map(task => {
        const taskUser = state.users.find(u => u.id === task.userId);
        const userName = taskUser ? taskUser.name : 'Unknown';

        let statusBadge = '';
        if (task.status === 'completed') statusBadge = '<span class="badge badge-success">مكتملة</span>';
        else if (task.status === 'in-progress') statusBadge = '<span class="badge badge-warning">جاري العمل</span>';
        else statusBadge = '<span class="badge badge-danger">قيد الانتظار</span>';

        const showOwner = state.currentUser.role !== ROLES.EMPLOYEE;
        const canEdit = (
            state.currentUser.role === ROLES.ADMIN ||
            (state.currentUser.role === ROLES.SUPERVISOR && (task.userId === state.currentUser.id || taskUser?.supervisorId === state.currentUser.id)) ||
            (state.currentUser.role === ROLES.EMPLOYEE && task.userId === state.currentUser.id)
        );

        const actions = (showActions && canEdit) ? `
            <div style="display:flex; gap:0.25rem;" class="no-print">
                <button class="btn btn-secondary" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;" onclick="window.editTask(${task.id})"><i class="fa-solid fa-pen"></i></button>
                <button class="btn btn-danger" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;" onclick="window.deleteTask(${task.id})"><i class="fa-solid fa-trash"></i></button>
            </div>
        ` : '';

        return `
            <tr>
                <td>${task.title}</td>
                ${showOwner ? `<td><div class="badge badge-neutral">${userName}</div></td>` : ''}
                <td>${task.date}</td>
                <td class="details-col" style="max-width:200px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${task.description || '-'}</td>
                <td>${statusBadge}</td>
                ${showActions ? `<td>${actions}</td>` : ''}
            </tr>
        `;
    }).join('');

    return `
        <div class="table-container">
            <table>
                <thead>
                    <tr>
                        <th>العنوان</th>
                        ${state.currentUser.role !== ROLES.EMPLOYEE ? '<th>الموظف</th>' : ''}
                        <th>تاريخ</th>
                        <th class="details-col">التفاصيل</th>
                        <th>الحالة</th>
                        ${showActions ? '<th class="no-print">إجراءات</th>' : ''}
                    </tr>
                </thead>
                <tbody>${tasks.length ? rows : '<tr><td colspan="6" class="text-center">لا توجد مهام</td></tr>'}</tbody>
            </table>
        </div>
    `;
}

window.deleteTask = async (id) => {
    if (confirm('هل أنت متأكد من حذف هذه المهمة؟')) {
        state.tasks = state.tasks.filter(t => t.id !== id);
        await saveData();
        const activeNav = document.querySelector('.nav-item.active');
        if (activeNav) renderView(activeNav.dataset.view);
        else window.location.reload();
    }
};

window.editTask = (id) => {
    const task = state.tasks.find(t => t.id === id);
    if (!task) return;

    // Check if form is visible (we might be in Profile where form isn't rendered by default?)
    // This Edit User logic relies on the Form being present.
    // Ideally, we should open a Modal.
    const container = document.getElementById('add-task-container');
    if (!container) {
        alert('لا يمكن التعديل من هذه النافذة.');
        return;
    }

    container.classList.remove('hidden');
    document.getElementById('task-id').value = task.id;
    document.getElementById('task-title').value = task.title;
    document.getElementById('task-date').value = task.date;
    document.getElementById('task-description').value = task.description;
    document.getElementById('task-status').value = task.status;
    document.getElementById('btn-save-task').textContent = 'حفظ التعديلات';
    window.scrollTo(0, 0);
};

// --- Certificates Module ---
function renderCertificates(userIdFilter = null) {
    // Logic similar to renderTasks
    const headerHtml = `
        <div class="card-header" style="flex-wrap: wrap; gap: 1rem;">
            <h3 class="card-title">سجل الشهادات</h3>
            <div style="display: flex; gap: 0.5rem; width: 100%; max-width: 600px;">
                <input type="text" id="cert-search" class="form-input" placeholder="بحث اسم الموظف..." style="flex:1;">
                <input type="date" id="cert-date-from" class="form-input" style="width: auto;">
                <input type="date" id="cert-date-to" class="form-input" style="width: auto;">
                <button class="btn btn-secondary" id="btn-print-certs"><i class="fa-solid fa-print"></i> طباعة</button>
            </div>
             <button id="btn-open-add-cert" class="btn btn-primary"><i class="fa-solid fa-plus"></i> إضافة شهادة</button>
        </div>
    `;

    const addFormHtml = `
         <div id="add-cert-container" class="hidden" style="margin-bottom: 1rem; border: 2px solid var(--secondary); padding: 1rem; border-radius: var(--radius); background: white;">
            <div class="card-header">
                <h4 class="card-title">بيانات الشهادة</h4>
                <button id="close-add-cert" class="btn-plain"><i class="fa-solid fa-times"></i></button>
            </div>
            <form id="add-cert-form">
                <input type="hidden" name="id" id="cert-id">
                <div class="grid-2">
                    <div class="form-group">
                        <label class="form-label">اسم الدورة / الشهادة</label>
                        <input type="text" name="courseName" id="cert-name" class="form-input" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">جهة الإصدار</label>
                        <input type="text" name="provider" id="cert-provider" class="form-input" required>
                    </div>
                </div>
                <div class="grid-2">
                     <div class="form-group">
                        <label class="form-label">التاريخ</label>
                        <input type="date" name="date" id="cert-date" class="form-input" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">إرفاق الشهادة (صورة/ملف)</label>
                        <input type="file" id="cert-file" class="form-input" accept="image/*,.pdf">
                    </div>
                </div>
                <button type="submit" id="btn-save-cert" class="btn btn-secondary">حفظ</button>
            </form>
        </div>
    `;

    viewContainer.innerHTML = `<div class="card">${headerHtml}</div>` + addFormHtml + `<div id="certs-list-container"></div>`;

    const updateCertsList = () => {
        const search = document.getElementById('cert-search').value.toLowerCase();
        const fromDate = document.getElementById('cert-date-from').value;
        const toDate = document.getElementById('cert-date-to').value;

        let displayCerts = getAccessibleCertificates();
        if (userIdFilter) displayCerts = state.certificates.filter(c => c.userId === userIdFilter);

        displayCerts = displayCerts.filter(c => {
            const certUser = state.users.find(u => u.id === c.userId);
            const userName = certUser ? certUser.name.toLowerCase() : '';

            const matchesSearch = c.courseName.toLowerCase().includes(search) ||
                c.provider.toLowerCase().includes(search) ||
                userName.includes(search); // Added User Name Search

            let matchesDate = true;
            if (fromDate) matchesDate = matchesDate && c.date >= fromDate;
            if (toDate) matchesDate = matchesDate && c.date <= toDate;
            return matchesSearch && matchesDate;
        });

        document.getElementById('certs-list-container').innerHTML = createCertificatesTable(displayCerts, '', true);
    };

    updateCertsList();

    // Events
    document.getElementById('cert-search').addEventListener('input', updateCertsList);
    document.getElementById('cert-date-from').addEventListener('input', updateCertsList);
    document.getElementById('cert-date-to').addEventListener('input', updateCertsList);

    document.getElementById('btn-open-add-cert').addEventListener('click', () => {
        document.getElementById('cert-id-hidden').value = '';
        addCertificateForm.reset();
        fileUploadBox.classList.remove('has-file');
        fileNameDisplay.textContent = 'اختر الملف أو اسحبه هنا';
        addCertificateModal.classList.remove('hidden');
    });
    document.getElementById('close-add-cert').addEventListener('click', () => document.getElementById('add-cert-container').classList.add('hidden'));

    document.getElementById('btn-print-certs').addEventListener('click', () => {
        const printContent = document.getElementById('certs-list-container').innerHTML;

        let employeeHeader = '';
        if (userIdFilter) {
            const user = state.users.find(u => u.id === userIdFilter);
            if (user) employeeHeader = `<h3 style="margin:0.5rem 0;">الموظف: ${user.name}</h3>`;
        }

        const win = window.open('', '', 'height=700,width=900');
        win.document.write('<html><head><title>تقرير الشهادات</title>');
        win.document.write('<link rel="stylesheet" href="style.css">');
        win.document.write('<style>body{direction:rtl; padding:2rem; font-family: Cairo, sans-serif;} table{width:100%;border-collapse:collapse; margin-top:1rem;} th,td{border:1px solid #000;padding:8px;text-align:right;} .no-print{display:none;}</style>');
        win.document.write('</head><body>');

        // Header
        win.document.write('<div style="text-align:center; margin-bottom:20px;">');
        win.document.write('<img src="شعار السلطنة.png" style="width:100px; height:auto; margin-bottom:10px;">');
        win.document.write('<h2 style="margin:0.5rem 0;">هيئة حماية المستهلك</h2>');
        win.document.write('<h3 style="margin:0.5rem 0;">تقرير الشهادات</h3>');
        win.document.write(employeeHeader);
        win.document.write('</div>');

        // Content
        win.document.write(printContent);

        // Footer
        const footerUser = userIdFilter ? state.users.find(u => u.id === userIdFilter) : (state.currentUser.role === 'employee' ? state.currentUser : null);

        if (footerUser) {
            win.document.write(`
                <div style="margin-top: 50px; display: flex; justify-content: space-between; page-break-inside: avoid;">
                    <div style="text-align: right;">
                        <p><strong>اسم الموظف:</strong> ${footerUser.name}</p>
                        <p><strong>التوقيع:</strong> ..............................</p>
                    </div>
                     <div style="text-align: left; margin-left: 2rem;">
                        <p><strong>الاعتماد:</strong> ..............................</p>
                    </div>
                </div>
            `);
        }

        win.document.write('</body></html>');
        win.document.close();
        setTimeout(() => win.print(), 500);
    });

    const form = document.getElementById('add-cert-form');
    const fileInput = document.getElementById('cert-file');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const id = formData.get('id');
        const targetUserId = userIdFilter || state.currentUser.id;

        // File Handling
        let fileUrl = '#';
        const file = fileInput.files[0];
        if (file) {
            if (file.size > 2 * 1024 * 1024) {
                alert('عذراً، حجم الملف كبير جداً.');
                return;
            }
            try {
                fileUrl = await new Promise((resolve) => {
                    const reader = new FileReader();
                    reader.onload = (e) => resolve(e.target.result);
                    reader.readAsDataURL(file);
                });
            } catch (err) { alert('خطأ في القراءة'); return; }
        } else if (id) {
            const existing = state.certificates.find(c => c.id == id);
            if (existing) fileUrl = existing.url;
        }

        const certData = {
            id: id ? Number(id) : Date.now(),
            userId: id ? state.certificates.find(c => c.id == id).userId : Number(targetUserId),
            courseName: formData.get('courseName'),
            provider: formData.get('provider'),
            date: formData.get('date'),
            url: fileUrl
        };

        if (id) {
            const index = state.certificates.findIndex(c => c.id == id);
            if (index > -1) state.certificates[index] = certData;
        } else {
            state.certificates.push(certData);
        }

        try {
            await saveData();
            document.getElementById('add-cert-container').classList.add('hidden');
            form.reset();
            updateCertsList();
        } catch (e) {
            alert('خطأ في الحفظ.');
        }
    });
}

function createCertificatesTable(certs, title, showActions) {
    const rows = certs.map(cert => {
        const certUser = state.users.find(u => u.id === cert.userId);
        const showOwner = state.currentUser.role !== ROLES.EMPLOYEE;

        const canEdit = showActions && (
            state.currentUser.role === ROLES.ADMIN ||
            (state.currentUser.role === ROLES.SUPERVISOR && (cert.userId === state.currentUser.id || certUser?.supervisorId === state.currentUser.id)) ||
            (state.currentUser.role === ROLES.EMPLOYEE && cert.userId === state.currentUser.id)
        );

        const actions = (showActions && canEdit) ? `
             <div style="display:flex; gap:0.25rem;" class="no-print">
                <button class="btn btn-secondary" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;" onclick="window.editCert(${cert.id})"><i class="fa-solid fa-pen"></i></button>
                <button class="btn btn-danger" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;" onclick="window.deleteCert(${cert.id})"><i class="fa-solid fa-trash"></i></button>
             </div>
        ` : '';

        let fileLink = '<span class="text-muted">-</span>';
        // Check for new filename field (uploaded file)
        if (cert.filename) {
            fileLink = `<a href="certificates/${cert.filename}" target="_blank" class="btn btn-primary" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;"><i class="fa-solid fa-download"></i> تحميل</a>`;
        }
        // Fall back to old url field (data URL)
        else if (cert.url && cert.url !== '#' && cert.url.startsWith('data:')) {
            fileLink = `<button onclick="let w = window.open(); w.document.write('<iframe src=\\'${cert.url}\\' frameborder=\\'0\\' style=\\'border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;\\' allowfullscreen></iframe>');" class="btn btn-primary" style="padding: 0.25rem 0.5rem; font-size: 0.8rem;"><i class="fa-solid fa-eye"></i> عرض</button>`;
        }

        return `
           <tr>
               <td>${cert.certName || cert.courseName || '-'}</td>
               <td>${cert.issuer || cert.provider || '-'}</td>
               ${showOwner ? `<td>${certUser?.name || '-'}</td>` : ''}
               <td>${cert.dateObtained || cert.date || '-'}</td>
               <td><div class="no-print">${fileLink}</div></td>
               <td>${actions}</td>
           </tr>
        `;
    }).join('');

    return `
       <div class="table-container">
           <table>
               <thead>
                   <tr>
                       <th>اسم الدورة</th>
                       <th>جهة الإصدار</th>
                       ${state.currentUser.role !== ROLES.EMPLOYEE ? '<th>الموظف</th>' : ''}
                       <th>تاريخ</th>
                       <th class="no-print">المرفقات</th>
                       ${showActions ? '<th class="no-print">إجراءات</th>' : ''}
                   </tr>
               </thead>
               <tbody>${certs.length ? rows : '<tr><td colspan="6" class="text-center">لا توجد شهادات</td></tr>'}</tbody>
           </table>
       </div>
   `;
}

window.deleteCert = async (id) => {
    if (confirm('هل أنت متأكد؟')) {
        const cert = state.certificates.find(c => c.id === id);
        
        // Delete uploaded file if exists
        if (cert && cert.filename) {
            fetch('upload.php', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ filename: cert.filename })
            }).catch(err => console.log('خطأ في حذف الملف:', err));
        }
        
        state.certificates = state.certificates.filter(c => c.id !== id);
        await saveData();
        const activeNav = document.querySelector('.nav-item.active');
        if (activeNav) renderView(activeNav.dataset.view);
        else window.location.reload();
    }
};

window.editCert = (id) => {
    const cert = state.certificates.find(c => c.id === id);
    if (!cert) return;

    // Populate modal with certificate data
    document.getElementById('cert-id-hidden').value = cert.id;
    addCertificateForm.elements['certName'].value = cert.certName || cert.courseName || '';
    addCertificateForm.elements['issuer'].value = cert.issuer || cert.provider || '';
    addCertificateForm.elements['dateObtained'].value = cert.dateObtained || cert.date || '';
    addCertificateForm.elements['notes'].value = cert.notes || '';
    
    // Reset file input but show the filename if exists
    certFileInput.value = '';
    if (cert.filename) {
        fileUploadBox.classList.add('has-file');
        fileNameDisplay.textContent = `✓ ${cert.filename} (موجود)`;
    } else {
        fileUploadBox.classList.remove('has-file');
        fileNameDisplay.textContent = 'اختر الملف أو اسحبه هنا';
    }
    
    // Update modal title
    const modalTitle = addCertificateModal.querySelector('h3');
    modalTitle.textContent = 'تعديل الشهادة';
    
    // Open modal
    addCertificateModal.classList.remove('hidden');
    window.scrollTo(0, 0);
};

// --- Admin User Management ---
window.deleteUser = async (userId) => {
    if (userId === state.currentUser.id) {
        alert('لا يمكنك حذف حسابك الحالي!');
        return;
    }
    if (confirm('هل أنت متأكد من حذف هذا الموظف؟ سيتم حذف جميع المهام والشهادات المرتبطة به.')) {
        // Delete User
        state.users = state.users.filter(u => u.id !== userId);
        // Delete Related Data
        state.tasks = state.tasks.filter(t => t.userId !== userId);
        state.certificates = state.certificates.filter(c => c.userId !== userId);

        await saveDataToServer('users', state.users);
        await saveData();
        renderEmployees();
    }
};

window.editUser = (userId) => {
    const user = state.users.find(u => u.id === userId);
    if (!user) return;
    openAddUserModal(user);
};

window.addUser = () => {
    openAddUserModal();
};

// Modal Logic for User
function openAddUserModal(userToEdit = null) {
    // Check if modal exists, if not create it dynamically or use existing hidden one
    // We'll use a dynamic sweetalert-like or simple custom modal
    // For now, let's look if 'user-modal' exists in HTML? 
    // It's likely NOT in HTML specific to this.
    // I'll implement a simple prompt-based or inject a modal.
    // In previous versions, we had a modal in HTML?
    // Let's assume we need to inject one.

    // Quick and dirty: Use strict prompt or inject a form overlay.
    // Better: Inject a nice modal form.

    const modalId = 'user-modal-overlay';
    let modal = document.getElementById(modalId);

    if (modal) modal.remove(); // Re-create to reset

    const isEdit = !!userToEdit;

    const modalHtml = `
        <div id="${modalId}" style="position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;justify-content:center;align-items:center;z-index:1000;">
            <div class="card" style="width:90%;max-width:500px;background:white;padding:1.5rem;">
                <h3 class="card-title mb-4">${isEdit ? 'تعديل موظف' : 'إضافة موظف جديد'}</h3>
                <form id="user-form-modal">
                    <input type="hidden" name="id" value="${isEdit ? userToEdit.id : ''}">
                    <div class="form-group">
                        <label class="form-label">الاسم الكامل</label>
                        <input type="text" name="name" class="form-input" required value="${isEdit ? userToEdit.name : ''}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">اسم المستخدم (للدخول)</label>
                        <input type="text" name="username" class="form-input" required value="${isEdit ? userToEdit.username : ''}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">كلمة المرور</label>
                        <input type="text" name="password" class="form-input" required value="${isEdit ? userToEdit.password : ''}">
                    </div>
                    <div class="form-group">
                        <label class="form-label">الدور</label>
                        <select name="role" class="form-select">
                            <option value="employee" ${isEdit && userToEdit.role === 'employee' ? 'selected' : ''}>موظف</option>
                            <option value="supervisor" ${isEdit && userToEdit.role === 'supervisor' ? 'selected' : ''}>مشرف</option>
                            <option value="admin" ${isEdit && userToEdit.role === 'admin' ? 'selected' : ''}>مدير نظام</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label class="form-label">القسم</label>
                        <input type="text" name="department" class="form-input" value="${isEdit ? (userToEdit.department || '') : ''}">
                    </div>
                    ${isEdit ? '' : `<div class="form-group" id="supervisor-select-group">
                        <label class="form-label">المشرف المباشر</label>
                        <select name="supervisorId" class="form-select">
                            <option value="">لا يوجد</option>
                            ${state.users.filter(u => u.role === 'supervisor').map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
                        </select>
                    </div>`}
                    <div style="display:flex; gap:0.5rem; justify-content:flex-end; margin-top:1rem;">
                        <button type="button" class="btn btn-neutral" onclick="document.getElementById('${modalId}').remove()">إلغاء</button>
                        <button type="submit" class="btn btn-primary">حفظ</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);

    document.getElementById('user-form-modal').addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);

        const userData = {
            id: isEdit ? Number(formData.get('id')) : Date.now(),
            name: formData.get('name'),
            username: formData.get('username'),
            password: formData.get('password'),
            role: formData.get('role'),
            department: formData.get('department'),
            supervisorId: formData.get('supervisorId') ? Number(formData.get('supervisorId')) : null,
            avatar: isEdit ? userToEdit.avatar : 'https://cdn-icons-png.flaticon.com/512/3135/3135715.png',
            evaluation: isEdit ? userToEdit.evaluation : null
        };

        if (isEdit) {
            const index = state.users.findIndex(u => u.id === userData.id);
            if (index > -1) state.users[index] = { ...state.users[index], ...userData };
        } else {
            // Check username uniqueness
            if (state.users.some(u => u.username === userData.username)) {
                alert('اسم المستخدم موجود مسبقاً');
                return;
            }
            state.users.push(userData);
        }

        await saveDataToServer('users', state.users);
        renderEmployees();
        document.getElementById(modalId).remove();
        alert('تم الحفظ بنجاح');
    });
}
function renderEmployees() {
    const canAddUser = state.currentUser.role === ROLES.ADMIN;

    viewContainer.innerHTML = `
        <div class="card">
            <div class="card-header">
                <h3 class="card-title">قائمة الموظفين</h3>
                ${canAddUser ? `<button id="btn-add-user" class="btn btn-primary" style="font-size: 0.9rem;"><i class="fa-solid fa-plus"></i> إضافة موظف</button>` : ''}
            </div>
            <div class="form-group">
                <input type="text" id="employee-search" class="form-input" placeholder="بحث باسم الموظف...">
            </div>
            <div class="table-container" id="employees-table-container"></div>
        </div>
    `;

    const updateTable = (query = '') => {
        const users = getAccessibleUsers().filter(u => u.name.includes(query) || u.username.includes(query));
        const rows = users.map(u => {
            const evaluation = u.evaluation || '-';
            let badgeClass = 'badge-neutral';
            if (evaluation === 'Excellent') badgeClass = 'badge-success';
            if (evaluation === 'Acceptable') badgeClass = 'badge-warning';

            return `
            <tr>
                <td><div style="display:flex;align-items:center;gap:0.5rem;"><img src="${u.avatar}" style="width:30px;height:30px;border-radius:50%"> ${u.name}</div></td>
                <td>${u.username}</td>
                <td><span class="badge badge-neutral">${getRoleName(u.role)}</span></td>
                <td>${u.supervisorId ? state.users.find(s => s.id === u.supervisorId)?.name : '-'}</td>
                <td><span class="badge ${badgeClass}">${getEvaluationLabel(evaluation)}</span></td>
                <td>
                    <div style="display:flex; gap:0.5rem;">
                         <button class="btn btn-secondary" style="padding:0.25rem 0.5rem;font-size:0.8rem;" onclick="window.viewEmployeeProfile(${u.id})">عرض</button>
                        ${canAddUser ? `
                            <button class="btn btn-primary" style="padding:0.25rem 0.5rem;font-size:0.8rem;" onclick="window.editUser(${u.id})"><i class="fa-solid fa-pen"></i></button>
                            ${u.id !== state.currentUser.id ? `<button class="btn btn-danger" style="padding:0.25rem 0.5rem;font-size:0.8rem;" onclick="window.deleteUser(${u.id})"><i class="fa-solid fa-trash"></i></button>` : ''}
                        ` : ''}
                    </div>
                </td>
            </tr>
            `;
        }).join('');

        document.getElementById('employees-table-container').innerHTML = `
            <table>
                <thead><tr><th>الاسم</th><th>المستخدم</th><th>الدور</th><th>المشرف</th><th>التقييم</th><th>إجراءات</th></tr></thead>
                <tbody>${users.length ? rows : '<tr><td colspan="6" class="text-center">لا توجد نتائج</td></tr>'}</tbody>
            </table>
        `;
    };

    updateTable();
    document.getElementById('employee-search').addEventListener('input', (e) => updateTable(e.target.value));
    if (canAddUser) {
        document.getElementById('btn-add-user').addEventListener('click', () => openAddUserModal());
    }
}

// --- My Profile Module (Self Edit) ---
function renderMyProfile() {
    const user = state.currentUser;
    viewContainer.innerHTML = `
        <div class="card" style="max-width: 600px; margin: 0 auto;">
            <div class="card-header">
                <h3 class="card-title">تعديل ملفي الشخصي</h3>
            </div>
            <form id="my-profile-form">
                <div class="grid-2">
                    <div class="form-group">
                        <label class="form-label">الاسم</label>
                        <input type="text" name="name" class="form-input" value="${user.name}" required>
                    </div>
                    <div class="form-group">
                        <label class="form-label">كلمة المرور</label>
                        <input type="text" name="password" class="form-input" value="${user.password}" required>
                    </div>
                </div>
                <!-- Role and Username are Read-Only for Self-Edit usually, can be changed if requested -->
                <div class="form-group">
                    <label class="form-label">اسم المستخدم</label>
                    <input type="text" class="form-input" value="${user.username}" disabled style="background:#f1f5f9; cursor:not-allowed;">
                </div>
                <button type="submit" class="btn btn-primary">حفظ التكرار</button>
            </form>
        </div>
    `;

    document.getElementById('my-profile-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);

        // Update User in State
        const targetUser = state.users.find(u => u.id === user.id);
        if (targetUser) {
            targetUser.name = formData.get('name');
            targetUser.password = formData.get('password');

            // Update Current User Session
            state.currentUser = targetUser;
            localStorage.setItem('ems_user', JSON.stringify(targetUser));

            // Persist All Users to Server
            await saveDataToServer('users', state.users);

            alert('تم تحديث البيانات بنجاح!');
            updateUserInfo();
        }
    });
}

// --- Helpers & Modals ---
function getEvaluationLabel(evalKey) {
    const map = { 'Excellent': 'ممتاز', 'Very Good': 'جيد جداً', 'Good': 'جيد', 'Acceptable': 'مقبول', '-': 'غير مقيم' };
    return map[evalKey] || evalKey;
}

window.viewEmployeeProfile = (userId) => {
    const user = state.users.find(u => u.id === userId);
    if (!user) return;
    pageTitle.textContent = `ملف الموظف: ${user.name}`;

    // Pass userId to filter tasks/certs for THIS user
    // We need to render tasks/certs but ONLY for this user. 
    // The render functions now support userIdFilter.

    // Re-implement view logic:
    // We want to show a custom view that combines everything.

    const userTasks = state.tasks.filter(t => t.userId === userId);
    const userCerts = state.certificates.filter(c => c.userId === userId);

    let evalSection = '';
    if (state.currentUser.role === ROLES.ADMIN) {
        evalSection = `
            <div class="card mb-4" style="border: 2px solid var(--secondary);">
                <div class="card-header"><h3 class="card-title">تقييم الأداء</h3></div>
                <div style="display: flex; gap: 1rem;">
                    <select id="eval-select" class="form-select">
                        <option value="">اختر التقييم...</option>
                        <option value="Excellent" ${user.evaluation === 'Excellent' ? 'selected' : ''}>ممتاز</option>
                        <option value="Very Good" ${user.evaluation === 'Very Good' ? 'selected' : ''}>جيد جداً</option>
                        <option value="Good" ${user.evaluation === 'Good' ? 'selected' : ''}>جيد</option>
                        <option value="Acceptable" ${user.evaluation === 'Acceptable' ? 'selected' : ''}>مقبول</option>
                    </select>
                    <button class="btn btn-primary" onclick="window.saveEvaluation(${user.id})">حفظ</button>
                </div>
            </div>
        `;
    }

    viewContainer.innerHTML = `
        <button class="btn btn-primary mb-4" onclick="renderView('employees')"><i class="fa-solid fa-arrow-right"></i> عودة لقائمة الموظفين</button>
        ${evalSection}
        <div class="grid-2 mb-4">
            ${createStatCard('إجمالي المهام', userTasks.length, 'fa-list-check', 'primary')}
            ${createStatCard('الشهادات', userCerts.length, 'fa-certificate', 'warning')}
        </div>
        
        <div id="profile-tasks-area"></div>
        <div class="mb-4"></div>
        <div id="profile-certs-area"></div>
    `;

    // Inject the Searchable/Addable Views into this specific container
    // We need to slightly hack `viewContainer` global context or refactor renderTasks to target a specific element.
    // For now, let's just clear viewContainer and use the specific areas? No, renderTasks replaces viewContainer content if no filter.
    // My previous edit to renderTasks supported `userIdFilter` but it replaced `viewContainer.innerHTML` if `userIdFilter` was present? 
    // Wait, line 245: `if (!userIdFilter) viewContainer.innerHTML = '';` -> Correct.
    // But it sets `const parentContainer = ...`. It doesn't use it.
    // I need to fix renderTasks/renderCertificates to DO append to `viewContainer` or acceptable target if filter is present.

    // Actually, `window.viewEmployeeProfile` replaces `viewContainer.innerHTML` first.
    // Then we want to append the Tasks/Certs views.

    // Let's manually call render functions but passing a target selector? 
    // Or just render the table HTML directly here reusing helper?
    // The user wants "Add/Remove" capability here. `renderTasks` has the Add Form.

    // Reuse renderTasks logic is best to keep "Search/Filter/Add" features.
    // I'll update `renderTasks` to accept a target container ID.

    // Quick Fix:
    setTimeout(() => {
        // We override the viewContainer for a moment
        const originalContainer = viewContainer;
        const tasksArea = document.getElementById('profile-tasks-area');
        const certsArea = document.getElementById('profile-certs-area');

        // This is tricky with global viewContainer usage in those functions.
        // Let's just use the `createTasksTable` and `createCertificatesTable` helpers which are pure HTML generators?
        // But we lose the "Search/Filter/Add" logic which is inside `renderTasks`.

        // I will refactor `renderTasks` in the next step to be cleaner. 
        // For now, I'll put a placeholder.
        tasksArea.innerHTML = '<div class="card"><div class="card-header"><h3>المهام</h3></div>' + createTasksTable(userTasks, '', true) + '</div>';
        certsArea.innerHTML = '<div class="card"><div class="card-header"><h3>الشهادات</h3></div>' + createCertificatesTable(userCerts, '', true) + '</div>';
    }, 0);
};

window.saveEvaluation = async (userId) => {
    const val = document.getElementById('eval-select').value;
    const user = state.users.find(u => u.id === userId);
    if (user) {
        user.evaluation = val;
        await saveDataToServer('users', state.users);
        alert('تم حفظ التقييم');
    }
};

window.editUser = (userId) => {
    const user = state.users.find(u => u.id === userId);
    if (user) openAddUserModal(user);
};

function openAddUserModal(userToEdit = null) {
    addUserModal.classList.remove('hidden');
    const title = document.querySelector('#add-user-modal h3');
    if (title) title.textContent = userToEdit ? 'تعديل بيانات الموظف' : 'إضافة موظف جديد';

    newUserSupervisorSelect.innerHTML = '<option value="">لا يوجد</option>';
    state.users.filter(u => u.role === ROLES.SUPERVISOR || u.role === ROLES.ADMIN).forEach(u => {
        const option = document.createElement('option');
        option.value = u.id;
        option.textContent = `${u.name} (${getRoleName(u.role)})`;
        newUserSupervisorSelect.appendChild(option);
    });

    if (userToEdit) {
        document.getElementById('user-id-hidden').value = userToEdit.id;
        addUserForm.elements['name'].value = userToEdit.name;
        addUserForm.elements['username'].value = userToEdit.username;
        addUserForm.elements['password'].value = userToEdit.password;
        addUserForm.elements['role'].value = userToEdit.role;
        addUserForm.elements['supervisorId'].value = userToEdit.supervisorId || '';
    } else {
        document.getElementById('user-id-hidden').value = '';
        addUserForm.reset();
    }
}

closeUserModalBtn.addEventListener('click', () => addUserModal.classList.add('hidden'));

// Certificate Modal Listeners
closeCertModalBtn.addEventListener('click', () => {
    addCertificateModal.classList.add('hidden');
    addCertificateForm.reset();
    fileUploadBox.classList.remove('has-file');
    fileNameDisplay.textContent = 'اختر الملف أو اسحبه هنا';
});

// File input change event
certFileInput.addEventListener('change', function() {
    if (this.files && this.files[0]) {
        const file = this.files[0];
        fileUploadBox.classList.add('has-file');
        fileNameDisplay.textContent = `✓ ${file.name}`;
    }
});

// Drag and drop for file upload
fileUploadBox.addEventListener('dragover', (e) => {
    e.preventDefault();
    fileUploadBox.style.opacity = '0.7';
});

fileUploadBox.addEventListener('dragleave', () => {
    fileUploadBox.style.opacity = '1';
});

fileUploadBox.addEventListener('drop', (e) => {
    e.preventDefault();
    fileUploadBox.style.opacity = '1';
    const files = e.dataTransfer.files;
    if (files && files[0]) {
        certFileInput.files = files;
        const file = files[0];
        fileUploadBox.classList.add('has-file');
        fileNameDisplay.textContent = `✓ ${file.name}`;
    }
});

// Certificate form submission
addCertificateForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    
    const certId = formData.get('id');
    const certFile = formData.get('certFile');
    let uploadedFilename = null;
    
    // If there's a file, upload it first
    if (certFile && certFile.size > 0) {
        const uploadFormData = new FormData();
        uploadFormData.append('certFile', certFile);
        
        try {
            const uploadResponse = await fetch('upload.php', {
                method: 'POST',
                body: uploadFormData
            });
            
            const uploadResult = await uploadResponse.json();
            
            if (!uploadResult.success) {
                alert('خطأ في رفع الملف: ' + uploadResult.error);
                return;
            }
            
            uploadedFilename = uploadResult.filename;
        } catch (error) {
            alert('فشل رفع الملف: ' + error.message);
            return;
        }
    }
    
    // Create certificate object
    const newCert = {
        id: certId || Date.now(),
        userId: state.currentUser.id,
        certName: formData.get('certName'),
        issuer: formData.get('issuer'),
        dateObtained: formData.get('dateObtained'),
        notes: formData.get('notes'),
        filename: uploadedFilename,
        uploadedAt: new Date().toISOString()
    };
    
    // Save certificate
    if (certId) {
        const certIndex = state.certificates.findIndex(c => c.id == certId);
        if (certIndex >= 0) {
            state.certificates[certIndex] = { ...state.certificates[certIndex], ...newCert };
        }
    } else {
        state.certificates.push(newCert);
    }
    
    await saveData();
    alert(certId ? 'تم تحديث الشهادة!' : 'تم إضافة الشهادة بنجاح!');
    addCertificateModal.classList.add('hidden');
    addCertificateForm.reset();
    fileUploadBox.classList.remove('has-file');
    fileNameDisplay.textContent = 'اختر الملف أو اسحبه هنا';
    
    // Refresh the certificates view if it's currently active
    if (document.querySelector('.nav-item[data-view="certificates"]').classList.contains('active')) {
        renderCertificates();
    }
});

addUserForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const id = formData.get('id');

    if (id) {
        const user = state.users.find(u => u.id == id);
        if (user) {
            user.name = formData.get('name');
            user.username = formData.get('username');
            user.password = formData.get('password');
            user.role = formData.get('role');
            user.supervisorId = formData.get('supervisorId') ? Number(formData.get('supervisorId')) : null;
        }
    } else {
        const newUser = {
            id: Date.now(),
            name: formData.get('name'),
            username: formData.get('username'),
            password: formData.get('password'),
            role: formData.get('role'),
            supervisorId: formData.get('supervisorId') ? Number(formData.get('supervisorId')) : null,
            avatar: `https://ui-avatars.com/api/?name=${formData.get('name')}&background=random`
        };
        state.users.push(newUser);
    }

    await saveDataToServer('users', state.users);
    alert(id ? 'تم التحديث!' : 'تم الإضافة!');
    addUserModal.classList.add('hidden');
    addUserForm.reset();
    if (document.querySelector('.nav-item[data-view="employees"]').classList.contains('active')) renderEmployees();
});

// Helpers
function getAccessibleTasks() {
    const user = state.currentUser;
    if (user.role === ROLES.ADMIN) return state.tasks;
    if (user.role === ROLES.SUPERVISOR) {
        const myEmployees = state.users.filter(u => u.supervisorId === user.id).map(u => u.id);
        return state.tasks.filter(t => t.userId === user.id || myEmployees.includes(t.userId));
    }
    return state.tasks.filter(t => t.userId === user.id);
}

function getAccessibleCertificates() {
    const user = state.currentUser;
    if (user.role === ROLES.ADMIN) return state.certificates;
    if (user.role === ROLES.SUPERVISOR) {
        const myEmployees = state.users.filter(u => u.supervisorId === user.id).map(u => u.id);
        return state.certificates.filter(c => c.userId === user.id || myEmployees.includes(c.userId));
    }
    return state.certificates.filter(c => c.userId === user.id);
}

function getAccessibleUsers() {
    return state.currentUser.role === ROLES.ADMIN ? state.users : state.currentUser.role === ROLES.SUPERVISOR ? state.users.filter(u => u.supervisorId === state.currentUser.id || u.id === state.currentUser.id) : [state.currentUser];
}

async function saveData() {
    // Save to server and local storage
    await saveDataToServer('tasks', state.tasks);
    await saveDataToServer('certificates', state.certificates);
}

init();
