document.addEventListener('DOMContentLoaded', () => {
    const USERS_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>`;
    const TRASH_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
    const LEAVE_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>`;
    const ARROW_RIGHT_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`;

    // Single shared storage keys read by BOTH Teacher and Student tabs on the same origin
    const STORAGE_CLASSROOMS = 'classio_shared_classrooms_v1';
    const STORAGE_ENROLLMENTS = 'classio_shared_enrollments_v1';
    const STORAGE_MATERIALS = 'classio_shared_materials_v1';
    const STORAGE_ASSIGNMENTS = 'classio_student_assignments';

    // IndexedDB stores real PDF/file blobs without hitting localStorage's ~5 MB cap
    const FILES_DB_NAME = 'classio_files_db';
    const FILES_STORE = 'files';

    const syncChannel = (() => {
        try {
            return typeof BroadcastChannel !== 'undefined'
                ? new BroadcastChannel('classio_demo_sync')
                : null;
        } catch (_) {
            return null;
        }
    })();

    const activeBlobUrls = [];
    window.addEventListener('beforeunload', () => {
        activeBlobUrls.forEach((u) => {
            try { URL.revokeObjectURL(u); } catch (_) {}
        });
    });

    function detectIsStudent() {
        const page = (document.body?.dataset?.page || '').toLowerCase();
        const path = window.location.pathname.toLowerCase();
        if (page === 'student-classrooms' || document.body?.classList.contains('role-student') || path.includes('/student/')) return true;
        if (page === 'teacher-classrooms' || document.body?.classList.contains('role-teacher') || path.includes('/teacher/')) return false;
        if (document.getElementById('createClassroomModal') || document.getElementById('uploadMaterialModal')) return false;
        if (document.getElementById('kpiEnrolledCount') || document.getElementById('materialPreviewModal')) return true;
        return false;
    }

    const isStudent = detectIsStudent();

    // ==================== HELPERS ====================

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = String(text ?? '');
        return div.innerHTML;
    }

    function setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    function formatBytes(bytes) {
        const n = Number(bytes);
        if (!Number.isFinite(n) || n <= 0) return '';
        if (n < 1024) return `${n} B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    }

    function formatToday() {
        const d = new Date();
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        return `${dd}-${mm}-${d.getFullYear()}`;
    }

    function getExtFromFileName(fileName, fallback = 'PDF') {
        if (!fileName || !String(fileName).includes('.')) return fallback.toUpperCase();
        return String(fileName).split('.').pop().toUpperCase().slice(0, 6) || fallback.toUpperCase();
    }

    function getThemeForTitle(title) {
        const lower = (title || '').toLowerCase();
        if (lower.includes('java') || lower.includes('operating')) return 'java-theme';
        if (lower.includes('database') || lower.includes('dbms')) return 'database-theme';
        if (lower.includes('web') || lower.includes('network')) return 'web-theme';
        const themes = ['java-theme', 'database-theme', 'web-theme'];
        return themes[(title || '').length % themes.length];
    }

    function generateUniqueCode(prefix, list) {
        const existing = new Set(list.map((c) => String(c.code || '').toUpperCase()));
        let code = '';
        let attempts = 0;
        do {
            const num = Math.floor(100 + Math.random() * 900);
            code = `${prefix}-${num}`;
            attempts++;
        } while (existing.has(code) && attempts < 50);
        return code;
    }

    function copyTextToClipboard(text) {
        if (!text) return;
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text).catch(() => {});
            return;
        }
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        try { document.execCommand('copy'); } catch (_) {}
        temp.remove();
    }

    function showToast(message, isError = false) {
        let toast = document.getElementById('classioToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'classioToast';
            Object.assign(toast.style, {
                position: 'fixed',
                bottom: '24px',
                right: '24px',
                zIndex: '2000',
                padding: '13px 18px',
                borderRadius: '12px',
                fontWeight: '700',
                fontSize: '0.92rem',
                boxShadow: '0 14px 30px rgba(0,0,0,0.18)',
                transition: 'opacity 0.2s ease'
            });
            document.body.appendChild(toast);
        }
        toast.style.background = isError ? '#be123c' : '#064e3b';
        toast.style.color = '#ffffff';
        toast.textContent = message;
        toast.hidden = false;
        toast.style.opacity = '1';

        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => { toast.hidden = true; }, 220);
        }, 3200);
    }

    function readJson(key, fallback) {
        try {
            const parsed = JSON.parse(localStorage.getItem(key) || 'null');
            return parsed !== null ? parsed : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function broadcastSync(topic = 'classroom') {
        try {
            syncChannel?.postMessage({ topic, at: Date.now() });
        } catch (_) {}
    }

    // ==================== USER IDENTITY (ROLE-SAFE) ====================

    let currentUserName = isStudent ? 'Demo Student' : 'Class Instructor';
    let currentUserEmail = isStudent ? 'student@classio.learning' : 'teacher@classio.learning';

    try {
        const storedUser = JSON.parse(
            localStorage.getItem('classioUser') || localStorage.getItem('user') || 'null'
        );
        if (storedUser && (storedUser.name || storedUser.email)) {
            const storedRole = String(storedUser.role || '').toLowerCase();
            const roleMatches =
                !storedRole ||
                (isStudent && storedRole === 'student') ||
                (!isStudent && storedRole === 'teacher');

            if (roleMatches) {
                currentUserName = storedUser.name || storedUser.fullName || currentUserName;
                if (storedUser.email) {
                    currentUserEmail = String(storedUser.email).trim().toLowerCase();
                }
            }
        }

        const roleLabel = isStudent ? 'Student' : 'Teacher';
        const initial = currentUserName.charAt(0).toUpperCase();
        setText('profileInitial', initial);
        setText('profileAvatarLarge', initial);
        setText('profileName', currentUserName);
        setText('profileRole', roleLabel);
        setText('profileEmail', currentUserEmail);
        setText('drawerProfileInitial', initial);
        setText('drawerProfileName', currentUserName);
        setText('drawerProfileRole', isStudent ? `${roleLabel} Account` : roleLabel);
    } catch (_) {}

    // ==================== INDEXEDDB FOR REAL PDF / FILE UPLOADS ====================

    function openFilesDb() {
        return new Promise((resolve, reject) => {
            if (!window.indexedDB) {
                reject(new Error('IndexedDB unavailable in this browser'));
                return;
            }
            const req = indexedDB.open(FILES_DB_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(FILES_STORE)) {
                    db.createObjectStore(FILES_STORE, { keyPath: 'id' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
        });
    }

    async function saveFileBlob(id, file) {
        const db = await openFilesDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(FILES_STORE, 'readwrite');
            tx.objectStore(FILES_STORE).put({
                id: String(id),
                name: file.name,
                type: file.type || 'application/octet-stream',
                size: file.size,
                blob: file
            });
            tx.oncomplete = () => { db.close(); resolve(); };
            tx.onerror = () => { db.close(); reject(tx.error || new Error('File save failed')); };
        });
    }

    async function getFileRecord(id) {
        const db = await openFilesDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(FILES_STORE, 'readonly');
            const req = tx.objectStore(FILES_STORE).get(String(id));
            req.onsuccess = () => { db.close(); resolve(req.result || null); };
            req.onerror = () => { db.close(); reject(req.error || new Error('File read failed')); };
        });
    }

    async function deleteFileBlob(id) {
        try {
            const db = await openFilesDb();
            await new Promise((resolve) => {
                const tx = db.transaction(FILES_STORE, 'readwrite');
                tx.objectStore(FILES_STORE).delete(String(id));
                tx.oncomplete = () => { db.close(); resolve(); };
                tx.onerror = () => { db.close(); resolve(); };
            });
        } catch (_) {}
    }

    // ==================== SEED DATA (INITIALIZED ONCE) ====================

    const DEFAULT_CLASSROOMS = [
        {
            title: 'Java Programming',
            subject: 'Computer Science',
            section: 'CSE - A',
            instructor: 'Prof. Ramya',
            code: 'JAVA-402',
            students: '40',
            desc: 'Core Java, OOP principles, collections framework, and exception handling.'
        },
        {
            title: 'Database Management',
            subject: 'Information Systems',
            section: 'CSE - B',
            instructor: 'Prof. Suresh Kumar',
            code: 'DBMS-819',
            students: '35',
            desc: 'Relational schema design, SQL queries, normalization, and transaction control.'
        },
        {
            title: 'Web Development',
            subject: 'Frontend Engineering',
            section: 'IT - A',
            instructor: 'Prof. Anitha Devi',
            code: 'WEB-553',
            students: '38',
            desc: 'Semantic HTML5, responsive CSS layouts, DOM scripting, and web accessibility.'
        },
        {
            title: 'Operating Systems',
            subject: 'Computer Science',
            section: 'CSE - C',
            instructor: 'Prof. Karthik Raj',
            code: 'OS-614',
            students: '42',
            desc: 'Process scheduling, deadlocks, memory management, and Linux system calls.'
        },
        {
            title: 'Computer Networks',
            subject: 'Networking',
            section: 'IT - B',
            instructor: 'Prof. Priya Menon',
            code: 'NET-730',
            students: '39',
            desc: 'OSI & TCP/IP layers, subnetting, routing protocols, and socket programming.'
        }
    ];

    const DEFAULT_MATERIALS = [
        {
            id: 'mat-1',
            title: 'Java Basics Notes',
            meta: '1.8 MB · Programming Notes',
            classroom: 'Java Programming',
            classCode: 'JAVA-402',
            ext: 'PDF',
            date: '18-11-2026',
            hasRealFile: false
        },
        {
            id: 'mat-2',
            title: 'SQL Practice Guide',
            meta: '1.2 MB · Practice Resource',
            classroom: 'Database Management',
            classCode: 'DBMS-819',
            ext: 'PDF',
            date: '19-11-2026',
            hasRealFile: false
        },
        {
            id: 'mat-3',
            title: 'HTML and CSS Notes',
            meta: '2.1 MB · Web Development Resource',
            classroom: 'Web Development',
            classCode: 'WEB-553',
            ext: 'PDF',
            date: '20-11-2026',
            hasRealFile: false
        },
        {
            id: 'mat-4',
            title: 'CPU Scheduling Lab Sheet',
            meta: '1.4 MB · Process Management',
            classroom: 'Operating Systems',
            classCode: 'OS-614',
            ext: 'PDF',
            date: '22-11-2026',
            hasRealFile: false
        },
        {
            id: 'mat-5',
            title: 'Subnetting Cheat Sheet',
            meta: '0.9 MB · Quick Reference',
            classroom: 'Computer Networks',
            classCode: 'NET-730',
            ext: 'PDF',
            date: '23-11-2026',
            hasRealFile: false
        }
    ];

    function ensureSeedData() {
        if (localStorage.getItem(STORAGE_CLASSROOMS) === null) {
            localStorage.setItem(STORAGE_CLASSROOMS, JSON.stringify(DEFAULT_CLASSROOMS));
        }
        if (localStorage.getItem(STORAGE_ENROLLMENTS) === null) {
            const seedEmail = isStudent ? currentUserEmail : 'student@classio.learning';
            const seedName = isStudent ? currentUserName : 'Demo Student';
            const rows = ['JAVA-402', 'DBMS-819', 'WEB-553'].map((code) => ({
                classCode: code,
                studentEmail: seedEmail,
                studentName: seedName,
                enrolledAt: formatToday()
            }));
            localStorage.setItem(STORAGE_ENROLLMENTS, JSON.stringify(rows));
        }
        if (localStorage.getItem(STORAGE_MATERIALS) === null) {
            localStorage.setItem(STORAGE_MATERIALS, JSON.stringify(DEFAULT_MATERIALS));
        }
    }

    ensureSeedData();

    // ==================== STATE ====================

    let allClassrooms = [];
    let allEnrollments = [];
    let myClassrooms = [];
    let allMaterials = [];
    let activeCode = null;
    let activePreviewMaterial = null;

    function loadStateFromStorage() {
        allClassrooms = readJson(STORAGE_CLASSROOMS, []);
        if (!Array.isArray(allClassrooms)) allClassrooms = [];

        allEnrollments = readJson(STORAGE_ENROLLMENTS, []);
        if (!Array.isArray(allEnrollments)) allEnrollments = [];

        allMaterials = readJson(STORAGE_MATERIALS, []);
        if (!Array.isArray(allMaterials)) allMaterials = [];

        if (isStudent) {
            const joinedCodes = new Set(
                allEnrollments
                    .filter((e) => String(e.studentEmail || '').toLowerCase() === currentUserEmail)
                    .map((e) => String(e.classCode || '').toUpperCase())
            );
            myClassrooms = allClassrooms.filter((c) =>
                joinedCodes.has(String(c.code || '').toUpperCase())
            );
        } else {
            myClassrooms = [...allClassrooms];
        }

        if (!activeCode || !myClassrooms.some((c) => c.code === activeCode)) {
            activeCode = myClassrooms[0]?.code || null;
        }
    }

    function saveClassrooms(list) {
        allClassrooms = list;
        localStorage.setItem(STORAGE_CLASSROOMS, JSON.stringify(list));
    }

    function saveEnrollments(list) {
        allEnrollments = list;
        localStorage.setItem(STORAGE_ENROLLMENTS, JSON.stringify(list));
    }

    function saveMaterials(list) {
        allMaterials = list;
        localStorage.setItem(STORAGE_MATERIALS, JSON.stringify(list));
    }

    function getPendingAssignmentsCount() {
        const list = readJson(STORAGE_ASSIGNMENTS, []);
        return Array.isArray(list) ? list.filter((a) => a.status === 'pending').length : 0;
    }

    // ==================== DOM REFS ====================

    const navDrawer = document.getElementById('navDrawer');
    const drawerOverlay = document.getElementById('drawerOverlay');
    const menuBtn = document.getElementById('menuToggleBtn');
    const plusMenuBtn = document.getElementById('plusMenuBtn');
    const plusDropdown = document.getElementById('plusDropdown');
    const profileBtn = document.getElementById('profileBtn');
    const profileDropdown = document.getElementById('profileDropdown');

    const createModal = document.getElementById('createClassroomModal');
    const joinModal = document.getElementById('joinClassroomModal');
    const uploadModal = document.getElementById('uploadMaterialModal');
    const previewModal = document.getElementById('materialPreviewModal');

    const classroomGrid = document.getElementById('classroomGrid');
    const classroomSearch = document.getElementById('classroomSearch');
    const classroomFilter = document.getElementById('classroomFilter');
    const classroomEmptyState = document.getElementById('classroomEmptyState');
    const detailsSection = document.getElementById('classroomDetailsSection');

    const materialSearch = document.getElementById('materialSearch');
    const materialSearchBtn = document.getElementById('materialSearchBtn');
    const materialFilter = document.getElementById('materialFilter');
    const materialsTableBody = document.getElementById('materialsTableBody');

    // ==================== DRAWER / DROPDOWNS / MODALS ====================

    function setDrawerOpen(isOpen) {
        if (!navDrawer || !drawerOverlay) return;
        navDrawer.classList.toggle('open', isOpen);
        navDrawer.setAttribute('aria-hidden', String(!isOpen));
        drawerOverlay.hidden = !isOpen;
        document.body.classList.toggle('drawer-open', isOpen);
        menuBtn?.setAttribute('aria-expanded', String(isOpen));
    }

    function setPlusDropdownOpen(isOpen) {
        if (!plusDropdown) return;
        plusDropdown.hidden = !isOpen;
        plusMenuBtn?.setAttribute('aria-expanded', String(isOpen));
    }

    function setProfileOpen(isOpen) {
        if (!profileDropdown) return;
        profileDropdown.hidden = !isOpen;
        profileBtn?.setAttribute('aria-expanded', String(isOpen));
    }

    function closeAllModals() {
        if (createModal) createModal.hidden = true;
        if (joinModal) joinModal.hidden = true;
        if (uploadModal) uploadModal.hidden = true;
        if (previewModal) previewModal.hidden = true;
    }

    function openModal(modal) {
        if (!modal) return;
        closeAllModals();
        setDrawerOpen(false);
        setPlusDropdownOpen(false);
        setProfileOpen(false);
        modal.hidden = false;
        modal.querySelector('input, select, textarea')?.focus();
    }

    async function triggerDownload(mat) {
        if (!mat) return;
        if (!mat.hasRealFile) {
            showToast('No downloadable file is attached to this sample note.', true);
            return;
        }
        try {
            const rec = await getFileRecord(mat.id);
            if (!rec?.blob) {
                showToast('Stored file not found in browser storage.', true);
                return;
            }
            const url = URL.createObjectURL(rec.blob);
            activeBlobUrls.push(url);
            const a = document.createElement('a');
            a.href = url;
            a.download = rec.name || mat.fileName || `${mat.title}.${mat.ext.toLowerCase()}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            showToast(`Downloading "${a.download}"`);
        } catch (err) {
            showToast(`Download failed: ${err.message}`, true);
        }
    }

    async function openPreviewModal(mat) {
        if (!mat) return;
        activePreviewMaterial = mat;

        let blobUrl = null;
        let record = null;
        if (mat.hasRealFile) {
            try {
                record = await getFileRecord(mat.id);
                if (record?.blob) {
                    blobUrl = URL.createObjectURL(record.blob);
                    activeBlobUrls.push(blobUrl);
                }
            } catch (err) {
                showToast(`Could not load file: ${err.message}`, true);
            }
        }

        const body = document.getElementById('materialPreviewBody');
        if (!previewModal || !body) {
            if (blobUrl) window.open(blobUrl, '_blank', 'noopener');
            else showToast(`Previewing "${mat.title}" (${mat.ext}) — no file attached yet.`);
            return;
        }

        setText('previewModalTitle', mat.title);

        if (blobUrl && record) {
            const isPdf = (record.type || '').includes('pdf') || mat.ext === 'PDF';
            const isImage = (record.type || '').startsWith('image/');
            const fileName = record.name || mat.fileName || `${mat.title}.${mat.ext.toLowerCase()}`;

            const viewerHtml = isPdf
                ? `<iframe src="${blobUrl}" title="${escapeHtml(mat.title)}" style="width:100%;height:55vh;border:1px solid #e2e8f0;border-radius:8px;margin-top:10px;"></iframe>`
                : isImage
                    ? `<img src="${blobUrl}" alt="${escapeHtml(mat.title)}" style="max-width:100%;max-height:55vh;border-radius:8px;margin-top:10px;display:block;" />`
                    : `<p style="margin-top:10px;color:#475569;">File attached: <strong>${escapeHtml(fileName)}</strong></p>`;

            body.innerHTML = `
                <p><strong>Classroom:</strong> ${escapeHtml(mat.classroom)} &middot; <strong>Format:</strong> ${escapeHtml(mat.ext)} &middot; <strong>Uploaded:</strong> ${escapeHtml(mat.date)}</p>
                <p style="margin-top:4px;"><strong>Details:</strong> ${escapeHtml(mat.meta)}</p>
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;">
                    <a href="${blobUrl}" target="_blank" rel="noopener" class="material-action" style="text-decoration:none;">Open in New Tab</a>
                </div>
                ${viewerHtml}
            `;
        } else {
            body.innerHTML = `
                <p><strong>Classroom:</strong> ${escapeHtml(mat.classroom)}</p>
                <p><strong>Format:</strong> ${escapeHtml(mat.ext)}</p>
                <p><strong>Uploaded:</strong> ${escapeHtml(mat.date)}</p>
                <p><strong>Details:</strong> ${escapeHtml(mat.meta)}</p>
                <p style="margin-top:10px;font-size:0.88rem;color:#64748b;">Sample note — upload a real PDF from the Teacher view to preview it here.</p>
            `;
        }

        openModal(previewModal);
    }

    // ==================== RENDERING ====================

    function getScopedMaterials() {
        const codes = new Set(myClassrooms.map((c) => String(c.code || '').toUpperCase()));
        const titles = new Set(myClassrooms.map((c) => String(c.title || '').toLowerCase()));
        return allMaterials.filter(
            (m) =>
                (m.classCode && codes.has(String(m.classCode).toUpperCase())) ||
                titles.has(String(m.classroom || '').toLowerCase()) ||
                (!isStudent && m.classroom === 'General')
        );
    }

    function updateSummaryText() {
        const count = myClassrooms.length;
        const label = isStudent ? 'enrolled classroom' : 'active classroom';
        setText(
            'heroClassSummary',
            `${count} ${label}${count === 1 ? '' : 's'} synced live (demo mode).`
        );

        if (isStudent) {
            setText('kpiEnrolledCount', String(count));
            setText('kpiMaterialsCount', String(getScopedMaterials().length));
            setText('kpiPendingTasks', String(getPendingAssignmentsCount()));
            setText('kpiBatchLabel', myClassrooms[0]?.section || '—');
        }
    }

    function syncFilterDropdowns() {
        if (classroomFilter) {
            const prevSubject = classroomFilter.value || 'all';
            const subjects = [...new Set(myClassrooms.map((c) => c.subject).filter(Boolean))];
            classroomFilter.innerHTML = '<option value="all">All Subjects</option>';
            subjects.forEach((subj) => {
                const opt = document.createElement('option');
                opt.value = subj;
                opt.textContent = subj;
                classroomFilter.appendChild(opt);
            });
            classroomFilter.value = subjects.includes(prevSubject) ? prevSubject : 'all';
        }

        if (materialFilter) {
            const prevMat = materialFilter.value || 'all';
            materialFilter.innerHTML = '<option value="all">All Classrooms</option>';
            myClassrooms.forEach((cls) => {
                const opt = document.createElement('option');
                opt.value = cls.title;
                opt.textContent = cls.title;
                materialFilter.appendChild(opt);
            });
            materialFilter.value = myClassrooms.some((c) => c.title === prevMat) ? prevMat : 'all';
        }
    }

    function syncClassroomDetails(classroom) {
        if (!detailsSection) return;
        if (!classroom) {
            detailsSection.hidden = true;
            return;
        }

        activeCode = classroom.code;
        detailsSection.hidden = false;

        const matCount = allMaterials.filter(
            (m) =>
                (m.classCode && String(m.classCode).toUpperCase() === String(classroom.code).toUpperCase()) ||
                String(m.classroom || '').toLowerCase() === String(classroom.title || '').toLowerCase()
        ).length;

        setText('detailClassroomTitle', `${classroom.title} (${classroom.section})`);
        setText('detailClassroomDesc', classroom.desc || 'Active learning workspace.');
        setText('detailClassCode', classroom.code);
        setText('detailSubjectText', classroom.subject || 'General');
        setText('detailSectionText', classroom.section || 'Batch A');

        if (isStudent) {
            setText('detailInstructorText', classroom.instructor || 'Class Instructor');
            setText('detailMaterialsText', `${matCount} Material${matCount === 1 ? '' : 's'}`);
        } else {
            setText('detailStudentsText', `${classroom.students ?? '0'} Students`);
        }

        const copyDetailBtn = document.getElementById('copyDetailCodeBtn');
        if (copyDetailBtn) copyDetailBtn.dataset.code = classroom.code;

        document.querySelectorAll('#classroomGrid .classroom-card').forEach((card) => {
            card.classList.toggle('is-selected', card.dataset.code === classroom.code);
        });
    }

    function filterClassrooms() {
        const query = (classroomSearch?.value || '').toLowerCase().trim();
        const selectedSubject = classroomFilter?.value || 'all';
        const cards = document.querySelectorAll('#classroomGrid .classroom-card');
        let visibleCount = 0;

        cards.forEach((card) => {
            const matchSubject = selectedSubject === 'all' || card.dataset.subject === selectedSubject;
            const matchQuery = !query || card.textContent.toLowerCase().includes(query);
            const show = matchSubject && matchQuery;
            card.hidden = !show;
            if (show) visibleCount++;
        });

        if (classroomEmptyState) classroomEmptyState.hidden = visibleCount > 0;
    }

    function renderClassrooms() {
        if (!classroomGrid) return;

        const materialSelect = document.getElementById('materialClassroom');
        const prevSelect = materialSelect?.value || '';

        classroomGrid.innerHTML = '';
        if (materialSelect) materialSelect.innerHTML = '';

        if (myClassrooms.length === 0 && !classroomEmptyState) {
            classroomGrid.innerHTML = `<p style="color:var(--muted,#64748b);padding:16px 0;">${
                isStudent
                    ? 'You have not joined any classes yet. Join one below or click Join Class.'
                    : 'No classrooms yet. Click Create Classroom to add one.'
            }</p>`;
        }

        myClassrooms.forEach((cls) => {
            const themeClass = getThemeForTitle(cls.title);
            const initial = (cls.title || 'C').charAt(0).toUpperCase();
            const isSelected = cls.code === activeCode;
            const article = document.createElement('article');

            article.className = `classroom-card${isSelected ? ' is-selected' : ''}`;
            article.dataset.title = cls.title;
            article.dataset.subject = cls.subject || '';
            article.dataset.section = cls.section || '';
            article.dataset.code = cls.code;
            article.dataset.students = cls.students ?? '0';
            article.dataset.desc = cls.desc || '';

            const actionBtnHtml = isStudent
                ? `<button type="button" class="card-menu-btn leave-class-btn" aria-label="Leave ${escapeHtml(cls.title)}" title="Leave classroom">${LEAVE_ICON_SVG}</button>`
                : `<button type="button" class="card-menu-btn" aria-label="Remove ${escapeHtml(cls.title)}" title="Remove classroom">${TRASH_ICON_SVG}</button>`;

            const metaHtml = isStudent
                ? `<span>${escapeHtml(cls.instructor || 'Class Instructor')}</span><span>${USERS_ICON_SVG} ${escapeHtml(cls.students ?? '0')} Students</span>`
                : `<span>${USERS_ICON_SVG} ${escapeHtml(cls.students ?? '0')} Students</span><span>${escapeHtml(cls.subject)}</span>`;

            article.innerHTML = `
                <div class="classroom-card-top ${themeClass}">
                    <span class="classroom-subject-tag">${escapeHtml((cls.section || 'CLASS').toUpperCase())}</span>
                    <span class="classroom-card-icon">${escapeHtml(initial)}</span>
                </div>
                <div class="classroom-card-body">
                    <div class="classroom-card-title">
                        <div>
                            <h3>${escapeHtml(cls.title)}</h3>
                            <p>${escapeHtml(cls.desc || 'Classroom workspace.')}</p>
                        </div>
                        ${actionBtnHtml}
                    </div>
                    <div class="classroom-meta">${metaHtml}</div>
                    <div class="classroom-code">
                        <div>
                            <small>CLASS CODE</small>
                            <strong>${escapeHtml(cls.code)}</strong>
                        </div>
                        <button type="button" class="copy-code-btn" data-code="${escapeHtml(cls.code)}">Copy</button>
                    </div>
                    <a href="#classroomDetailsSection" class="classroom-view-link view-classroom-link">
                        View Classroom Details ${ARROW_RIGHT_ICON_SVG}
                    </a>
                </div>
            `;

            classroomGrid.appendChild(article);

            if (materialSelect) {
                const opt = document.createElement('option');
                opt.value = cls.title;
                opt.dataset.code = cls.code;
                opt.textContent = cls.title;
                materialSelect.appendChild(opt);
            }
        });

        if (materialSelect && prevSelect && [...materialSelect.options].some((o) => o.value === prevSelect)) {
            materialSelect.value = prevSelect;
        }

        syncFilterDropdowns();
        const selected = myClassrooms.find((c) => c.code === activeCode) || myClassrooms[0] || null;
        syncClassroomDetails(selected);
        updateSummaryText();
        filterClassrooms();
    }

    function renderAvailableClassesForStudent() {
        if (!isStudent || !classroomGrid) return;

        const enrolledCodes = new Set(myClassrooms.map((c) => String(c.code || '').toUpperCase()));
        const available = allClassrooms.filter(
            (c) => c.code && !enrolledCodes.has(String(c.code).toUpperCase())
        );

        let section = document.getElementById('availableClassesSection');
        if (!section) {
            section = document.createElement('section');
            section.id = 'availableClassesSection';
            section.style.marginTop = '28px';
            const anchor = detailsSection || classroomGrid.closest('section') || classroomGrid;
            anchor.parentNode.insertBefore(section, anchor.nextSibling);
        }

        if (available.length === 0) {
            section.hidden = true;
            section.innerHTML = '';
            return;
        }

        section.hidden = false;
        section.innerHTML = `
            <div style="margin-bottom:14px;">
                <h2 style="margin:0;font-size:1.25rem;">Available Classes to Join</h2>
                <p style="margin:4px 0 0;color:var(--muted,#64748b);font-size:0.9rem;">
                    Synced live from Teacher (${available.length} available).
                </p>
            </div>
            <div class="classroom-grid" id="availableClassroomGrid"></div>
        `;

        const availGrid = section.querySelector('#availableClassroomGrid');
        available.forEach((cls) => {
            const themeClass = getThemeForTitle(cls.title);
            const initial = (cls.title || 'C').charAt(0).toUpperCase();
            const article = document.createElement('article');
            article.className = 'classroom-card';
            article.innerHTML = `
                <div class="classroom-card-top ${themeClass}">
                    <span class="classroom-subject-tag">${escapeHtml((cls.section || 'CLASS').toUpperCase())}</span>
                    <span class="classroom-card-icon">${escapeHtml(initial)}</span>
                </div>
                <div class="classroom-card-body">
                    <div class="classroom-card-title">
                        <div>
                            <h3>${escapeHtml(cls.title)}</h3>
                            <p>${escapeHtml(cls.desc || 'Classroom workspace.')}</p>
                        </div>
                    </div>
                    <div class="classroom-meta">
                        <span>${escapeHtml(cls.instructor || 'Class Instructor')}</span>
                        <span>${USERS_ICON_SVG} ${escapeHtml(cls.students ?? '0')} Students</span>
                    </div>
                    <div class="classroom-code">
                        <div>
                            <small>CLASS CODE</small>
                            <strong>${escapeHtml(cls.code)}</strong>
                        </div>
                        <button type="button" class="quick-join-btn" data-join-code="${escapeHtml(cls.code)}" style="padding:7px 14px;border:none;border-radius:8px;background:#059669;color:#fff;font-weight:700;cursor:pointer;">Join Class</button>
                    </div>
                </div>
            `;
            availGrid.appendChild(article);
        });
    }

    function renderMaterials() {
        if (!materialsTableBody) return;

        const query = (materialSearch?.value || '').toLowerCase().trim();
        const selectedClass = materialFilter?.value || 'all';
        const scopedMats = getScopedMaterials();

        const filtered = scopedMats.filter((mat) => {
            const matchClass = selectedClass === 'all' ||
                String(mat.classroom || '').toLowerCase() === selectedClass.toLowerCase();
            const haystack = `${mat.title} ${mat.meta} ${mat.classroom} ${mat.ext}`.toLowerCase();
            return matchClass && (!query || haystack.includes(query));
        });

        materialsTableBody.innerHTML = '';

        if (filtered.length === 0) {
            const emptyMsg = isStudent
                ? 'No study materials available for your joined classes yet.'
                : 'No study materials match your search.';
            materialsTableBody.innerHTML = `
                <tr class="empty-search-row">
                    <td colspan="5" style="text-align:center; color:var(--muted); padding:24px;">
                        ${emptyMsg}
                    </td>
                </tr>
            `;
            return;
        }

        filtered.forEach((mat) => {
            const badge = mat.hasRealFile ? ' · File Ready' : '';
            const actionsHtml = isStudent
                ? `<button type="button" class="material-action" data-preview-id="${escapeHtml(mat.id)}">View</button>`
                : `<div class="material-actions">
                       <button type="button" class="material-action" data-preview-id="${escapeHtml(mat.id)}">Preview</button>
                       <button type="button" class="material-delete-btn" data-delete-id="${escapeHtml(mat.id)}" aria-label="Delete material" title="Delete material">${TRASH_ICON_SVG}</button>
                   </div>`;

            const tr = document.createElement('tr');
            tr.dataset.materialId = mat.id;
            tr.innerHTML = `
                <td>
                    <div class="material-name">
                        <span class="file-icon pdf-icon">${escapeHtml(mat.ext)}</span>
                        <div>
                            <strong>${escapeHtml(mat.title)}</strong>
                            <small>${escapeHtml(mat.meta + badge)}</small>
                        </div>
                    </div>
                </td>
                <td>${escapeHtml(mat.classroom)}</td>
                <td><span class="file-type">${escapeHtml(mat.ext)}</span></td>
                <td>${escapeHtml(mat.date)}</td>
                <td>${actionsHtml}</td>
            `;
            materialsTableBody.appendChild(tr);
        });
    }

    function refreshAll() {
        loadStateFromStorage();
        renderClassrooms();
        renderAvailableClassesForStudent();
        renderMaterials();
        updateSummaryText();
    }

    // ==================== CORE ACTIONS ====================

    function joinClassroomByCode(rawCode) {
        const code = String(rawCode || '').trim().toUpperCase();
        if (!code) {
            showToast('Please enter a valid Class Code.', true);
            return;
        }

        loadStateFromStorage();
        const clsIdx = allClassrooms.findIndex((c) => String(c.code || '').toUpperCase() === code);
        if (clsIdx === -1) {
            showToast(`No classroom found with code "${code}".`, true);
            return;
        }

        const already = allEnrollments.some(
            (e) =>
                String(e.classCode || '').toUpperCase() === code &&
                String(e.studentEmail || '').toLowerCase() === currentUserEmail
        );
        if (already) {
            activeCode = allClassrooms[clsIdx].code;
            closeAllModals();
            refreshAll();
            detailsSection?.scrollIntoView({ behavior: 'smooth' });
            showToast(`Already enrolled in "${allClassrooms[clsIdx].title}" (${code}).`);
            return;
        }

        allEnrollments.push({
            classCode: allClassrooms[clsIdx].code,
            studentEmail: currentUserEmail,
            studentName: currentUserName,
            enrolledAt: formatToday()
        });
        saveEnrollments(allEnrollments);

        const nextCount = (parseInt(allClassrooms[clsIdx].students, 10) || 0) + 1;
        allClassrooms[clsIdx] = { ...allClassrooms[clsIdx], students: String(nextCount) };
        saveClassrooms(allClassrooms);

        activeCode = allClassrooms[clsIdx].code;
        closeAllModals();
        broadcastSync('enrollment');
        refreshAll();
        document.getElementById('myClassrooms')?.scrollIntoView({ behavior: 'smooth' });
        showToast(`Joined "${allClassrooms[clsIdx].title}" (${allClassrooms[clsIdx].code})!`);
    }

    // ==================== INPUT & TAB SYNC LISTENERS ====================

    classroomSearch?.addEventListener('input', filterClassrooms);
    classroomFilter?.addEventListener('change', filterClassrooms);
    materialSearch?.addEventListener('input', renderMaterials);
    materialFilter?.addEventListener('change', renderMaterials);
    materialSearchBtn?.addEventListener('click', renderMaterials);

    window.addEventListener('storage', (e) => {
        if ([STORAGE_CLASSROOMS, STORAGE_ENROLLMENTS, STORAGE_MATERIALS, STORAGE_ASSIGNMENTS].includes(e.key)) {
            refreshAll();
        }
    });
    if (syncChannel) {
        syncChannel.onmessage = () => refreshAll();
    }

    // ==================== SUBMIT HANDLERS ====================

    document.addEventListener('submit', async (e) => {
        const form = e.target;

        if (form.id === 'createClassroomForm' && !isStudent) {
            e.preventDefault();

            const title = (document.getElementById('className')?.value || '').trim();
            const subject = (document.getElementById('classSubject')?.value || 'General').trim();
            const section = (document.getElementById('classSection')?.value || 'Batch A').trim();
            const desc = (
                document.getElementById('classDescription')?.value ||
                'Classroom resources, assignments, and coursework.'
            ).trim();
            if (!title) return;

            loadStateFromStorage();
            const prefix = title.replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'CLS';
            const code = generateUniqueCode(prefix, allClassrooms);

            const newClass = {
                title,
                subject,
                section,
                instructor: currentUserName,
                code,
                students: '0',
                desc
            };

            saveClassrooms([newClass, ...allClassrooms]);
            activeCode = code;
            form.reset();
            closeAllModals();
            broadcastSync('classroom');
            refreshAll();
            showToast(`Created "${title}" (Code: ${code})`);
            return;
        }

        if (form.id === 'joinClassroomForm') {
            e.preventDefault();
            const rawCode = (document.getElementById('joinClassCode')?.value || '').trim().toUpperCase();
            joinClassroomByCode(rawCode);
            form.reset();
            return;
        }

        if (form.id === 'uploadMaterialForm' && !isStudent) {
            e.preventDefault();

            const title = (document.getElementById('materialTitle')?.value || '').trim();
            const classSelect = document.getElementById('materialClassroom');
            const selectedTitle = classSelect?.value || myClassrooms[0]?.title || '';
            const selectedOption = classSelect?.selectedOptions?.[0];
            const file = document.getElementById('materialFile')?.files?.[0] || null;

            if (!title) return;
            if (!selectedTitle) {
                showToast('Create a classroom before uploading material.', true);
                return;
            }

            const classObj = allClassrooms.find(
                (c) =>
                    (selectedOption?.dataset?.code && c.code === selectedOption.dataset.code) ||
                    c.title === selectedTitle
            );

            const id = `mat-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
            let hasRealFile = false;

            if (file) {
                try {
                    await saveFileBlob(id, file);
                    hasRealFile = true;
                } catch (err) {
                    showToast(`Failed to store file: ${err.message}`, true);
                    return;
                }
            }

            const sizeLabel = file ? formatBytes(file.size) : '';
            const meta = [sizeLabel, file ? file.name : 'Uploaded Resource'].filter(Boolean).join(' · ');

            const newMaterial = {
                id,
                title,
                meta: meta || 'Uploaded Resource',
                classroom: classObj ? classObj.title : selectedTitle,
                classCode: classObj ? classObj.code : '',
                ext: file ? getExtFromFileName(file.name, 'PDF') : 'PDF',
                date: formatToday(),
                fileName: file ? file.name : null,
                hasRealFile
            };

            loadStateFromStorage();
            saveMaterials([newMaterial, ...allMaterials]);
            form.reset();
            closeAllModals();
            broadcastSync('material');
            refreshAll();
            showToast(`Uploaded "${title}" to ${newMaterial.classroom}`);
        }
    });

    // ==================== CLICK HANDLERS ====================

    document.addEventListener('click', async (e) => {
        const target = e.target;

        if (target.closest('#menuToggleBtn')) {
            e.stopPropagation();
            const willOpen = !navDrawer?.classList.contains('open');
            setDrawerOpen(willOpen);
            if (willOpen) {
                setPlusDropdownOpen(false);
                setProfileOpen(false);
            }
            return;
        }

        if (target.closest('#closeNavBtn, #drawerOverlay')) {
            setDrawerOpen(false);
            return;
        }

        if (target.closest('#logoutBtn')) {
            localStorage.removeItem('classioUser');
            localStorage.removeItem('user');
            window.location.href = '../pages/login.html';
            return;
        }

        if (target.closest('#plusMenuBtn')) {
            e.stopPropagation();
            const willOpen = Boolean(plusDropdown?.hidden);
            setPlusDropdownOpen(willOpen);
            if (willOpen) {
                setDrawerOpen(false);
                setProfileOpen(false);
            }
            return;
        }

        if (target.closest('#profileBtn')) {
            e.stopPropagation();
            const willOpen = Boolean(profileDropdown?.hidden);
            setProfileOpen(willOpen);
            if (willOpen) {
                setDrawerOpen(false);
                setPlusDropdownOpen(false);
            }
            return;
        }

        if (!isStudent && target.closest('#menuCreateClassBtn, #sectionCreateClassBtn, #heroCreateClassBtn')) {
            openModal(createModal);
            return;
        }

        if (target.closest('#menuJoinClassBtn, #sectionJoinClassBtn, #heroJoinClassBtn')) {
            openModal(joinModal);
            return;
        }

        if (!isStudent && target.closest('#openUploadMaterialBtn, #menuUploadMaterialBtn')) {
            if (myClassrooms.length === 0) {
                showToast('Create a classroom first before uploading material.', true);
                return;
            }
            openModal(uploadModal);
            return;
        }

        if (target.closest('#downloadMaterialBtn')) {
            await triggerDownload(activePreviewMaterial);
            closeAllModals();
            return;
        }

        if (
            target.classList.contains('modal-overlay') ||
            target.closest(
                '#closeCreateClassBtn, #cancelCreateClassBtn, #closeJoinClassBtn, #cancelJoinClassBtn, #closeUploadMaterialBtn, #cancelUploadMaterialBtn, #closePreviewModalBtn, #closePreviewBtn'
            )
        ) {
            closeAllModals();
            return;
        }

        const quickJoinBtn = target.closest('.quick-join-btn');
        if (quickJoinBtn) {
            joinClassroomByCode(quickJoinBtn.dataset.joinCode);
            return;
        }

        const copyBtn = target.closest('.copy-code-btn, #copyDetailCodeBtn');
        if (copyBtn) {
            const code = copyBtn.dataset.code || '';
            copyTextToClipboard(code);
            const originalText = copyBtn.textContent;
            copyBtn.textContent = 'Copied!';
            setTimeout(() => { copyBtn.textContent = originalText; }, 1500);
            if (code) showToast(`Class code "${code}" copied!`);
            return;
        }

        const viewLink = target.closest('.view-classroom-link');
        if (viewLink) {
            const code = viewLink.closest('.classroom-card')?.dataset.code;
            const found = myClassrooms.find((c) => c.code === code);
            if (found) syncClassroomDetails(found);
            return;
        }

        const cardActionBtn = target.closest('.card-menu-btn');
        if (cardActionBtn) {
            const card = cardActionBtn.closest('.classroom-card');
            const code = String(card?.dataset.code || '').toUpperCase();
            const title = card?.dataset.title || 'this classroom';

            const promptMsg = isStudent
                ? `Leave "${title}"? You can rejoin anytime using code ${code}.`
                : `Remove "${title}" and its materials?`;

            if (card && confirm(promptMsg)) {
                loadStateFromStorage();

                if (isStudent) {
                    const nextEnrollments = allEnrollments.filter(
                        (row) => !(
                            String(row.classCode || '').toUpperCase() === code &&
                            String(row.studentEmail || '').toLowerCase() === currentUserEmail
                        )
                    );
                    if (nextEnrollments.length !== allEnrollments.length) {
                        saveEnrollments(nextEnrollments);
                        const idx = allClassrooms.findIndex((c) => String(c.code || '').toUpperCase() === code);
                        if (idx !== -1) {
                            const nextCount = Math.max(0, (parseInt(allClassrooms[idx].students, 10) || 0) - 1);
                            allClassrooms[idx] = { ...allClassrooms[idx], students: String(nextCount) };
                            saveClassrooms(allClassrooms);
                        }
                    }
                    broadcastSync('enrollment');
                    showToast(`Left "${title}".`);
                } else {
                    const removedMats = allMaterials.filter(
                        (m) =>
                            String(m.classCode || '').toUpperCase() === code ||
                            String(m.classroom || '').toLowerCase() === title.toLowerCase()
                    );
                    for (const m of removedMats) {
                        if (m.hasRealFile) await deleteFileBlob(m.id);
                    }
                    saveClassrooms(allClassrooms.filter((c) => String(c.code || '').toUpperCase() !== code));
                    saveEnrollments(allEnrollments.filter((row) => String(row.classCode || '').toUpperCase() !== code));
                    saveMaterials(allMaterials.filter((m) => !removedMats.includes(m)));
                    broadcastSync('classroom');
                    showToast(`Removed "${title}".`);
                }

                if (activeCode && activeCode.toUpperCase() === code) activeCode = null;
                refreshAll();
            }
            return;
        }

        const previewBtn = target.closest('[data-preview-id]');
        if (previewBtn) {
            const previewId = previewBtn.dataset.previewId;
            const mat = allMaterials.find((m) => String(m.id) === String(previewId));
            openPreviewModal(mat);
            return;
        }

        const deleteMatBtn = target.closest('.material-delete-btn');
        if (!isStudent && deleteMatBtn) {
            const matId = deleteMatBtn.dataset.deleteId;
            const mat = allMaterials.find((m) => String(m.id) === String(matId));
            if (mat && confirm('Delete this study material?')) {
                if (mat.hasRealFile) await deleteFileBlob(mat.id);
                saveMaterials(allMaterials.filter((m) => String(m.id) !== String(matId)));
                broadcastSync('material');
                refreshAll();
                showToast('Study material deleted.');
            }
            return;
        }

        if (plusDropdown && !plusDropdown.hidden && !plusDropdown.contains(target)) {
            setPlusDropdownOpen(false);
        }
        if (profileDropdown && !profileDropdown.hidden && !profileDropdown.contains(target)) {
            setProfileOpen(false);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            setDrawerOpen(false);
            setPlusDropdownOpen(false);
            setProfileOpen(false);
            closeAllModals();
        }
    });

    refreshAll();
});