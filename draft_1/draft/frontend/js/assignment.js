document.addEventListener('DOMContentLoaded', () => {
    const CALENDAR_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>`;
    const TRASH_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
    const ARROW_RIGHT_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`;

    // Shared keys synced across Teacher & Student tabs on the same origin
    const STORAGE_CLASSROOMS = 'classio_shared_classrooms_v1';
    const STORAGE_ASSIGNMENTS = 'classio_shared_assignments_v1';
    const STORAGE_SUBMISSIONS = 'classio_shared_submissions_v1';
    // Mirror key read by classroom.js for kpiPendingTasks
    const STORAGE_STUDENT_ASSIGNMENTS_MIRROR = 'classio_student_assignments';

    const syncChannel = (() => {
        try {
            return typeof BroadcastChannel !== 'undefined'
                ? new BroadcastChannel('classio_demo_sync')
                : null;
        } catch (_) {
            return null;
        }
    })();

    const pendingGrid = document.getElementById('pendingAssignmentsGrid');
    const submittedGrid = document.getElementById('submittedAssignmentsGrid');
    const evaluatedGrid = document.getElementById('evaluatedAssignmentsGrid');
    const assignmentGrid = document.getElementById('assignmentGrid');

    function detectIsStudent() {
        const path = window.location.pathname.toLowerCase();
        const page = (document.body?.dataset?.page || '').toLowerCase();
        if (pendingGrid || submittedGrid || evaluatedGrid || page.includes('student') || path.includes('/student/')) return true;
        if (assignmentGrid || page.includes('teacher') || path.includes('/teacher/')) return false;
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

    function safeHref(url) {
        const trimmed = String(url || '').trim();
        if (!trimmed) return '';
        if (/^https?:\/\//i.test(trimmed)) return trimmed;
        return '';
    }

    function getThemeForClassroom(classroom) {
        const lower = String(classroom || '').toLowerCase();
        if (lower.includes('java') || lower.includes('operating')) return 'java-theme';
        if (lower.includes('database') || lower.includes('dbms')) return 'database-theme';
        return 'web-theme';
    }

    function formatDisplayDate(isoOrText) {
        if (!isoOrText) return '30 Dec 2026';
        const str = String(isoOrText).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        const d = new Date(`${str}T00:00:00`);
        if (Number.isNaN(d.getTime())) return str;
        return d.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    }

    function formatToday() {
        return new Date().toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    }

    function readJson(key, fallback) {
        try {
            const parsed = JSON.parse(localStorage.getItem(key) || 'null');
            return parsed !== null ? parsed : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function broadcastSync(topic = 'assignment') {
        try {
            syncChannel?.postMessage({ topic, at: Date.now() });
        } catch (_) {}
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

    // ==================== 1. ROLE-SAFE USER PROFILE SYNC ====================

    let currentUserName = isStudent ? 'Demo Student' : 'Ramya';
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
        setText('profileRole', `Role: ${roleLabel}`);
        setText('profileEmail', currentUserEmail);

        setText('drawerProfileInitial', initial);
        setText('drawerProfileName', currentUserName);
        setText('drawerProfileRole', currentUserEmail);
    } catch (_) {}

    // ==================== 2. SHARED SEED DATA ====================

    const DEFAULT_ASSIGNMENTS = [
        {
            id: 'asg-1',
            title: 'HTML and CSS Website',
            classroom: 'Web Development',
            subject: 'Web Development',
            classCode: 'WEB-553',
            teacher: 'Ramya',
            dueDate: '25 Nov 2026',
            maxMarks: 20,
            desc: 'Build a responsive multi-section webpage using semantic HTML5 and modern CSS.'
        },
        {
            id: 'asg-2',
            title: 'Machine Learning Basics',
            classroom: 'Artificial Intelligence',
            subject: 'Artificial Intelligence',
            classCode: '',
            teacher: 'Ramya',
            dueDate: '28 Nov 2026',
            maxMarks: 20,
            desc: 'Summarize supervised vs unsupervised learning with two real-world examples.'
        },
        {
            id: 'asg-3',
            title: 'SQL Queries',
            classroom: 'Database Management',
            subject: 'Database Management',
            classCode: 'DBMS-819',
            teacher: 'Ramya',
            dueDate: '20 Nov 2026',
            maxMarks: 20,
            desc: 'Write JOIN, GROUP BY, and subquery exercises against a normalized schema.'
        },
        {
            id: 'asg-4',
            title: 'HTML Fundamentals',
            classroom: 'Web Development',
            subject: 'Web Development',
            classCode: 'WEB-553',
            teacher: 'Ramya',
            dueDate: '12 Nov 2026',
            maxMarks: 20,
            desc: 'Create an accessible form layout using labels, fieldsets, and input validation.'
        }
    ];

    function buildDefaultSubmissions() {
        const seedEmail = isStudent ? currentUserEmail : 'student@classio.learning';
        const seedName = isStudent ? currentUserName : 'Demo Student';
        return [
            {
                id: 'sub-seed-3',
                assignmentId: 'asg-3',
                assignmentTitle: 'SQL Queries',
                classroom: 'Database Management',
                studentName: seedName,
                studentEmail: seedEmail,
                submittedAt: '19 Nov 2026',
                submissionLink: 'https://github.com/student/sql-queries',
                notes: 'Completed all 10 SQL query tasks.',
                status: 'submitted',
                marks: '',
                maxMarks: 20,
                feedback: '',
                isSampleSeed: true
            },
            {
                id: 'sub-seed-4',
                assignmentId: 'asg-4',
                assignmentTitle: 'HTML Fundamentals',
                classroom: 'Web Development',
                studentName: seedName,
                studentEmail: seedEmail,
                submittedAt: '11 Nov 2026',
                submissionLink: 'https://github.com/student/html-fundamentals',
                notes: 'Added accessible labels and HTML5 validation.',
                status: 'evaluated',
                marks: '18',
                maxMarks: 20,
                feedback: 'Good work. Keep improving!',
                isSampleSeed: true
            }
        ];
    }

    function ensureSeedData() {
        if (localStorage.getItem(STORAGE_ASSIGNMENTS) === null) {
            localStorage.setItem(STORAGE_ASSIGNMENTS, JSON.stringify(DEFAULT_ASSIGNMENTS));
        }
        if (localStorage.getItem(STORAGE_SUBMISSIONS) === null) {
            localStorage.setItem(STORAGE_SUBMISSIONS, JSON.stringify(buildDefaultSubmissions()));
        }
    }

    ensureSeedData();

    function loadAssignments() {
        const list = readJson(STORAGE_ASSIGNMENTS, []);
        return Array.isArray(list) ? list : [];
    }

    function saveAssignments(list) {
        localStorage.setItem(STORAGE_ASSIGNMENTS, JSON.stringify(list));
    }

    function loadSubmissions() {
        const list = readJson(STORAGE_SUBMISSIONS, []);
        return Array.isArray(list) ? list : [];
    }

    function saveSubmissions(list) {
        localStorage.setItem(STORAGE_SUBMISSIONS, JSON.stringify(list));
    }

    function loadClassrooms() {
        const list = readJson(STORAGE_CLASSROOMS, []);
        return Array.isArray(list) ? list : [];
    }

    function findStudentSubmission(submissions, assignmentId) {
        const exact = submissions.find(
            (s) =>
                s.assignmentId === assignmentId &&
                String(s.studentEmail || '').toLowerCase() === currentUserEmail
        );
        if (exact) return exact;
        return submissions.find((s) => s.assignmentId === assignmentId && s.isSampleSeed) || null;
    }

    function getStudentViewList() {
        const assignments = loadAssignments();
        const submissions = loadSubmissions();

        const viewList = assignments.map((a) => {
            const sub = findStudentSubmission(submissions, a.id);
            const max = Number(a.maxMarks || sub?.maxMarks || 20);
            const status = sub ? sub.status : 'pending';
            const marksLabel =
                status === 'evaluated'
                    ? `${sub.marks}/${max} Marks`
                    : status === 'submitted'
                        ? 'Not Evaluated'
                        : '';

            return {
                id: a.id,
                title: a.title,
                subject: a.subject || a.classroom || 'General',
                classroom: a.classroom || a.subject || 'General',
                teacher: a.teacher || 'Instructor',
                dueDate: a.dueDate || 'TBD',
                maxMarks: max,
                desc: a.desc || '',
                status,
                marks: marksLabel,
                rawMarks: sub?.marks || '',
                feedback: sub?.feedback || '',
                submissionLink: sub?.submissionLink || '',
                notes: sub?.notes || '',
                submittedAt: sub?.submittedAt || ''
            };
        });

        // Keep classroom.js KPI counter accurate
        try {
            localStorage.setItem(STORAGE_STUDENT_ASSIGNMENTS_MIRROR, JSON.stringify(viewList));
        } catch (_) {}

        return viewList;
    }

    function getTotalStudentsForClassroom(classroomName, classCode) {
        const classrooms = loadClassrooms();
        const match = classrooms.find(
            (c) =>
                (classCode && String(c.code || '').toUpperCase() === String(classCode).toUpperCase()) ||
                String(c.title || '').toLowerCase() === String(classroomName || '').toLowerCase()
        );
        const n = parseInt(match?.students, 10);
        return Number.isFinite(n) && n > 0 ? n : 40;
    }

    // ==================== 3. DRAWER, DROPDOWNS & MODALS ====================

    const navDrawer = document.getElementById('navDrawer') || document.getElementById('sandwichDrawer');
    const drawerOverlay = document.getElementById('drawerOverlay') || document.getElementById('drawerBackdrop');
    const menuBtn = document.getElementById('menuToggleBtn') || document.getElementById('sandwichBtn');
    const plusMenuBtn = document.getElementById('plusMenuBtn');
    const plusDropdown = document.getElementById('plusDropdown');
    const profileBtn = document.getElementById('profileBtn');
    const profileDropdown = document.getElementById('profileDropdown');

    const newAssignmentModal = document.getElementById('newAssignmentModal');
    const evaluateModal = document.getElementById('evaluateModal');
    const submitModalBackdrop = document.getElementById('submitModalBackdrop');

    const assignmentSearchInput = document.getElementById('assignmentSearch');
    const assignmentSearchBtn = document.getElementById('assignmentSearchBtn');
    const assignmentEmptyState = document.getElementById('assignmentEmptyState');

    const submissionSearchInput = document.getElementById('submissionSearch');
    const submissionSearchBtn = document.getElementById('submissionSearchBtn');
    const submissionsTableBody = document.getElementById('submissionsTableBody');
    const statusFilterEl = document.getElementById('assignmentStatusFilter');

    let activeSubmissionId = null;
    let activeMaxMarks = 100;

    function setDrawerOpen(isOpen) {
        if (!navDrawer || !drawerOverlay) return;
        navDrawer.classList.toggle('open', isOpen);
        navDrawer.classList.toggle('is-open', isOpen);
        navDrawer.setAttribute('aria-hidden', String(!isOpen));
        drawerOverlay.hidden = !isOpen;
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
        if (newAssignmentModal) newAssignmentModal.hidden = true;
        if (evaluateModal) evaluateModal.hidden = true;
        if (submitModalBackdrop) submitModalBackdrop.hidden = true;
    }

    function openModal(modal) {
        if (!modal) return;
        closeAllModals();
        setDrawerOpen(false);
        setPlusDropdownOpen(false);
        setProfileOpen(false);
        modal.hidden = false;
        modal.querySelector('input:not([type="hidden"]), select, textarea')?.focus();
    }

    // Injects submission info + feedback textarea into #evaluateForm if missing in HTML
    function ensureEvaluateExtras() {
        const form = document.getElementById('evaluateForm');
        if (!form) return { feedbackInput: null, infoBox: null };

        let infoBox = document.getElementById('evalSubmissionInfo');
        if (!infoBox) {
            infoBox = document.createElement('div');
            infoBox.id = 'evalSubmissionInfo';
            infoBox.style.cssText = 'background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:0.88rem;color:#334155;';
            form.insertBefore(infoBox, form.firstChild);
        }

        let feedbackInput = form.querySelector('#evalFeedbackInput, #evalFeedback, textarea[name="feedback"], textarea');
        if (!feedbackInput) {
            const wrap = document.createElement('div');
            wrap.className = 'form-group';
            wrap.style.marginTop = '12px';
            wrap.innerHTML = `
                <label for="evalFeedbackInput" style="display:block;font-weight:600;margin-bottom:6px;font-size:0.9rem;">Teacher Feedback</label>
                <textarea id="evalFeedbackInput" rows="3" placeholder="Write brief feedback for the student..." style="width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;font:inherit;resize:vertical;box-sizing:border-box;"></textarea>
            `;
            const submitActions = form.querySelector('.modal-actions, .form-actions, button[type="submit"]');
            if (submitActions) {
                const insertTarget = submitActions.matches('button[type="submit"]') ? submitActions : submitActions;
                insertTarget.parentNode.insertBefore(wrap, insertTarget);
            } else {
                form.appendChild(wrap);
            }
            feedbackInput = wrap.querySelector('#evalFeedbackInput');
        }

        return { feedbackInput, infoBox };
    }

    // ==================== 4. TEACHER PAGE RENDERING ====================

    function syncClassroomDropdown() {
        const select = document.getElementById('assignmentClassroom');
        if (!select) return;

        const classrooms = loadClassrooms();
        if (classrooms.length === 0) return;

        const prev = select.value;
        select.innerHTML = classrooms
            .map(
                (c) =>
                    `<option value="${escapeHtml(c.title)}" data-code="${escapeHtml(c.code || '')}">${escapeHtml(c.title)}${c.section ? ` (${escapeHtml(c.section)})` : ''}</option>`
            )
            .join('');

        if (prev && [...select.options].some((o) => o.value === prev)) {
            select.value = prev;
        }
    }

    function filterTeacherAssignments() {
        if (!assignmentGrid) return;
        const query = (assignmentSearchInput?.value || '').toLowerCase().trim();
        const cards = assignmentGrid.querySelectorAll('.assignment-item-card');
        let visibleCount = 0;

        cards.forEach((card) => {
            const matches = !query || card.textContent.toLowerCase().includes(query);
            card.hidden = !matches;
            if (matches) visibleCount++;
        });

        if (assignmentEmptyState) assignmentEmptyState.hidden = visibleCount > 0;
    }

    function filterSubmissions() {
        if (!submissionsTableBody) return;
        const query = (submissionSearchInput?.value || '').toLowerCase().trim();
        const rows = Array.from(submissionsTableBody.querySelectorAll('tr:not(.empty-search-row)'));
        let visibleCount = 0;

        rows.forEach((row) => {
            const matches = !query || row.textContent.toLowerCase().includes(query);
            row.hidden = !matches;
            if (matches) visibleCount++;
        });

        let emptyRow = submissionsTableBody.querySelector('.empty-search-row');
        if (visibleCount === 0) {
            if (!emptyRow) {
                emptyRow = document.createElement('tr');
                emptyRow.className = 'empty-search-row';
                emptyRow.innerHTML = `<td colspan="7" style="text-align:center; color:var(--muted); padding:24px;">No submission records match your search.</td>`;
                submissionsTableBody.appendChild(emptyRow);
            }
            emptyRow.hidden = false;
        } else if (emptyRow) {
            emptyRow.hidden = true;
        }
    }

    function renderTeacherAssignments() {
        if (!assignmentGrid) return;
        syncClassroomDropdown();

        const assignments = loadAssignments();
        const submissions = loadSubmissions();

        assignmentGrid.innerHTML = assignments.map((a) => {
            const classroom = a.classroom || a.subject || 'General';
            const themeClass = getThemeForClassroom(classroom);
            const initial = classroom.charAt(0).toUpperCase();
            const subCount = submissions.filter((s) => s.assignmentId === a.id).length;
            const totalStudents = getTotalStudentsForClassroom(classroom, a.classCode);

            return `
                <article class="classroom-card assignment-item-card" data-id="${escapeHtml(a.id)}" data-title="${escapeHtml(a.title)}" data-classroom="${escapeHtml(classroom)}">
                    <div class="classroom-card-top ${themeClass}">
                        <span class="classroom-subject-tag">${escapeHtml(classroom.toUpperCase())}</span>
                        <span class="classroom-card-icon">${escapeHtml(initial)}</span>
                    </div>

                    <div class="classroom-card-body">
                        <div class="classroom-card-title">
                            <div>
                                <h3>${escapeHtml(a.title)}</h3>
                                <p>${escapeHtml(a.desc || 'Complete the assigned coursework before the deadline.')}</p>
                            </div>
                            <button type="button" class="card-menu-btn" data-delete-assignment="${escapeHtml(a.id)}" aria-label="Delete ${escapeHtml(a.title)}" title="Delete assignment">${TRASH_ICON_SVG}</button>
                        </div>

                        <div class="classroom-meta">
                            <span>${CALENDAR_ICON_SVG} Due: ${escapeHtml(a.dueDate)}</span>
                            <span>${escapeHtml(String(a.maxMarks || 20))} Marks</span>
                        </div>

                        <div class="classroom-code">
                            <div>
                                <small>SUBMISSIONS</small>
                                <strong>${subCount} / ${totalStudents} Students</strong>
                            </div>
                            <span class="status-pill published-pill">Published</span>
                        </div>

                        <a href="#submissionRecords" class="classroom-view-link view-submissions-link" data-assignment="${escapeHtml(a.title)}">
                            View Submissions ${ARROW_RIGHT_ICON_SVG}
                        </a>
                    </div>
                </article>
            `;
        }).join('');

        filterTeacherAssignments();
    }

    function renderTeacherSubmissions() {
        if (!submissionsTableBody) return;
        const submissions = loadSubmissions();

        submissionsTableBody.innerHTML = submissions.map((sub) => {
            const isEvaluated = sub.status === 'evaluated';
            const pillClass = isEvaluated ? 'evaluated-pill' : 'submitted-pill';
            const pillText = isEvaluated ? 'Evaluated' : 'Submitted';
            const max = Number(sub.maxMarks || 20);
            const marksHtml = isEvaluated
                ? `<strong>${escapeHtml(sub.marks)} / ${escapeHtml(String(max))}</strong>`
                : `<span style="color:var(--muted,#64748b);">Pending</span>`;

            const href = safeHref(sub.submissionLink);
            const linkHtml = href
                ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener" style="color:#2563eb;text-decoration:underline;font-weight:600;">View Work</a>`
                : escapeHtml(sub.submissionLink || '—');

            return `
                <tr data-sub-id="${escapeHtml(sub.id)}">
                    <td>
                        <strong>${escapeHtml(sub.studentName || 'Student')}</strong>
                        <br><small style="color:var(--muted,#64748b);">${escapeHtml(sub.studentEmail || '')}</small>
                    </td>
                    <td>${escapeHtml(sub.assignmentTitle || 'Assignment')}</td>
                    <td>${escapeHtml(sub.classroom || 'General')}</td>
                    <td>${escapeHtml(sub.submittedAt || '—')}<br><small>${linkHtml}</small></td>
                    <td><span class="status-pill ${pillClass}">${pillText}</span></td>
                    <td class="marks-cell">${marksHtml}</td>
                    <td>
                        <button type="button" class="evaluate-btn"
                            data-sub-id="${escapeHtml(sub.id)}"
                            data-student="${escapeHtml(sub.studentName || 'Student')}"
                            data-assignment="${escapeHtml(sub.assignmentTitle || 'Assignment')}"
                            data-max="${escapeHtml(String(max))}"
                            data-marks="${escapeHtml(sub.marks || '')}"
                            data-feedback="${escapeHtml(sub.feedback || '')}">
                            ${isEvaluated ? 'Edit Grade' : 'Evaluate'}
                        </button>
                    </td>
                </tr>
            `;
        }).join('');

        filterSubmissions();
    }

    // ==================== 5. STUDENT PAGE RENDERING ====================

    function renderStudentAssignments() {
        if (!pendingGrid || !submittedGrid || !evaluatedGrid) return;

        const list = getStudentViewList();
        const query = (assignmentSearchInput?.value || '').toLowerCase().trim();
        const activeFilter = statusFilterEl?.value || 'all';

        const filtered = list.filter((item) => {
            if (!query) return true;
            return `${item.title} ${item.subject} ${item.teacher} ${item.classroom}`.toLowerCase().includes(query);
        });

        const pending = filtered.filter((a) => a.status === 'pending');
        const submitted = filtered.filter((a) => a.status === 'submitted');
        const evaluated = filtered.filter((a) => a.status === 'evaluated');

        setText('pendingSectionCount', String(pending.length));
        setText('submittedSectionCount', String(submitted.length));
        setText('evaluatedSectionCount', String(evaluated.length));

        document.querySelectorAll('.assignments-group[data-section]').forEach((sec) => {
            const sectionType = sec.getAttribute('data-section');
            sec.hidden = activeFilter !== 'all' && activeFilter !== sectionType;
        });

        pendingGrid.innerHTML = pending.length
            ? pending.map((item) => `
                <div class="assignment-card">
                    <div class="assignment-card-body">
                        <div class="assignment-info">
                            <span class="status pending">Pending</span>
                            <span class="due-date">Due: ${escapeHtml(item.dueDate)}</span>
                        </div>
                        <h3>${escapeHtml(item.title)}</h3>
                        <p>Subject: ${escapeHtml(item.subject)}</p>
                        <p>Assigned by: ${escapeHtml(item.teacher)} &middot; Max: ${escapeHtml(String(item.maxMarks))} Marks</p>
                        ${item.desc ? `<p style="font-size:0.88rem;color:var(--muted,#64748b);margin-top:4px;">${escapeHtml(item.desc)}</p>` : ''}
                        <button type="button" class="submit-btn open-submit-modal" data-id="${escapeHtml(item.id)}">
                            Submit Assignment
                        </button>
                    </div>
                </div>
            `).join('')
            : `<p class="empty-state">No pending assignments right now.</p>`;

        submittedGrid.innerHTML = submitted.length
            ? submitted.map((item) => {
                const href = safeHref(item.submissionLink);
                return `
                    <div class="assignment-card">
                        <div class="assignment-card-body">
                            <span class="status submitted">Submitted</span>
                            <h3>${escapeHtml(item.title)}</h3>
                            <p>Subject: ${escapeHtml(item.subject)}</p>
                            <p>Status: Submitted ${item.submittedAt ? `(${escapeHtml(item.submittedAt)})` : ''}</p>
                            <p>Marks: ${escapeHtml(item.marks || 'Not Evaluated')}</p>
                            ${href ? `<p>Work: <a href="${escapeHtml(href)}" target="_blank" rel="noopener" style="color:#2563eb;text-decoration:underline;">Open Link</a></p>` : ''}
                            ${item.notes ? `<p style="font-size:0.88rem;color:var(--muted,#64748b);">Notes: ${escapeHtml(item.notes)}</p>` : ''}
                        </div>
                    </div>
                `;
            }).join('')
            : `<p class="empty-state">No submitted assignments awaiting review.</p>`;

        evaluatedGrid.innerHTML = evaluated.length
            ? evaluated.map((item) => {
                const href = safeHref(item.submissionLink);
                return `
                    <div class="assignment-card">
                        <div class="assignment-card-body">
                            <span class="status evaluated">Evaluated</span>
                            <h3>${escapeHtml(item.title)}</h3>
                            <p>Subject: ${escapeHtml(item.subject)}</p>
                            <p>Status: Evaluated</p>
                            <h4 class="marks">${escapeHtml(item.marks)}</h4>
                            ${href ? `<p style="margin-bottom:6px;">Work: <a href="${escapeHtml(href)}" target="_blank" rel="noopener" style="color:#2563eb;text-decoration:underline;">Open Link</a></p>` : ''}
                            <div class="teacher-feedback">
                                Teacher Feedback: ${escapeHtml(item.feedback || 'Evaluated.')}
                            </div>
                        </div>
                    </div>
                `;
            }).join('')
            : `<p class="empty-state">No evaluated assignments yet.</p>`;
    }

    function refreshAll() {
        if (isStudent) {
            renderStudentAssignments();
        } else {
            renderTeacherAssignments();
            renderTeacherSubmissions();
        }
    }

    // ==================== 6. SEARCH, FILTERS & CROSS-TAB SYNC ====================

    if (assignmentGrid) {
        assignmentSearchInput?.addEventListener('input', filterTeacherAssignments);
        assignmentSearchBtn?.addEventListener('click', filterTeacherAssignments);
        submissionSearchInput?.addEventListener('input', filterSubmissions);
        submissionSearchBtn?.addEventListener('click', filterSubmissions);
    }

    if (pendingGrid && submittedGrid && evaluatedGrid) {
        assignmentSearchInput?.addEventListener('input', renderStudentAssignments);
        assignmentSearchBtn?.addEventListener('click', renderStudentAssignments);
        statusFilterEl?.addEventListener('change', renderStudentAssignments);
    }

    window.addEventListener('storage', (e) => {
        if ([STORAGE_ASSIGNMENTS, STORAGE_SUBMISSIONS, STORAGE_CLASSROOMS].includes(e.key)) {
            refreshAll();
        }
    });
    if (syncChannel) {
        syncChannel.onmessage = () => refreshAll();
    }

    // ==================== 7. FORM SUBMISSIONS (TEACHER & STUDENT) ====================

    document.addEventListener('submit', (e) => {
        const form = e.target;

        // Teacher: Publish New Assignment
        if (form.id === 'newAssignmentForm' && !isStudent) {
            e.preventDefault();
            const title = (document.getElementById('assignmentTitle')?.value || '').trim();
            const classSelect = document.getElementById('assignmentClassroom');
            const classroom = classSelect?.value || 'Java Programming';
            const classCode = classSelect?.selectedOptions?.[0]?.dataset?.code || '';
            const dueDate = document.getElementById('assignmentDueDate')?.value || '';
            const maxMarks = Math.max(1, Number(document.getElementById('assignmentMarks')?.value || 50));
            const desc = (
                document.getElementById('assignmentDesc')?.value ||
                'Complete the assigned coursework before the deadline.'
            ).trim();

            if (!title) return;

            const newAsg = {
                id: `asg-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                title,
                classroom,
                subject: classroom,
                classCode,
                teacher: currentUserName,
                dueDate: formatDisplayDate(dueDate),
                maxMarks,
                desc
            };

            const list = loadAssignments();
            saveAssignments([newAsg, ...list]);
            broadcastSync('assignment');
            refreshAll();

            form.reset();
            closeAllModals();
            showToast(`Published "${title}" — now visible to Student.`);
            return;
        }

        // Teacher: Save Evaluation Grade & Feedback
        if (form.id === 'evaluateForm' && !isStudent) {
            e.preventDefault();
            if (!activeSubmissionId) return;

            const rawMarks = (document.getElementById('evalMarksInput')?.value ?? '').trim();
            const numericMarks = Number(rawMarks);
            if (rawMarks === '' || Number.isNaN(numericMarks) || numericMarks < 0 || numericMarks > activeMaxMarks) {
                showToast(`Enter valid marks between 0 and ${activeMaxMarks}.`, true);
                return;
            }

            const feedbackEl = form.querySelector('#evalFeedbackInput, #evalFeedback, textarea[name="feedback"], textarea');
            const feedback = (feedbackEl?.value || '').trim();

            const submissions = loadSubmissions();
            const idx = submissions.findIndex((s) => s.id === activeSubmissionId);
            if (idx === -1) {
                showToast('Submission record no longer exists.', true);
                closeAllModals();
                return;
            }

            submissions[idx] = {
                ...submissions[idx],
                status: 'evaluated',
                marks: String(numericMarks),
                maxMarks: activeMaxMarks,
                feedback: feedback || 'Evaluated.'
            };

            saveSubmissions(submissions);
            broadcastSync('evaluation');
            refreshAll();

            form.reset();
            activeSubmissionId = null;
            closeAllModals();
            showToast(`Saved grade (${numericMarks}/${activeMaxMarks}) — synced to Student.`);
            return;
        }

        // Student: Confirm Assignment Submission
        if (form.id === 'submitAssignmentForm' && isStudent) {
            e.preventDefault();
            const assignmentId = document.getElementById('modalAssignmentId')?.value || '';
            const link = (document.getElementById('submissionLink')?.value || '').trim();
            const notes = (document.getElementById('submissionNotes')?.value || '').trim();

            const asg = loadAssignments().find((a) => a.id === assignmentId);
            if (!asg) {
                showToast('Assignment not found — please refresh.', true);
                closeAllModals();
                return;
            }

            const submissions = loadSubmissions();
            const existingIdx = submissions.findIndex(
                (s) =>
                    s.assignmentId === assignmentId &&
                    String(s.studentEmail || '').toLowerCase() === currentUserEmail
            );

            const record = {
                id: existingIdx !== -1 ? submissions[existingIdx].id : `sub-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                assignmentId: asg.id,
                assignmentTitle: asg.title,
                classroom: asg.classroom || asg.subject || 'General',
                studentName: currentUserName,
                studentEmail: currentUserEmail,
                submittedAt: formatToday(),
                submissionLink: link,
                notes,
                status: 'submitted',
                marks: '',
                maxMarks: Number(asg.maxMarks || 20),
                feedback: '',
                isSampleSeed: false
            };

            if (existingIdx !== -1) submissions[existingIdx] = record;
            else submissions.unshift(record);

            saveSubmissions(submissions);
            broadcastSync('submission');
            refreshAll();

            form.reset();
            closeAllModals();
            showToast(`Submitted "${asg.title}" — sent to Teacher for evaluation.`);
        }
    });

    // ==================== 8. GLOBAL CLICK DELEGATION ====================

    document.addEventListener('click', (e) => {
        const target = e.target;

        // Drawer Toggle
        if (target.closest('#menuToggleBtn, #sandwichBtn')) {
            e.stopPropagation();
            const willOpen = !navDrawer?.classList.contains('open');
            setDrawerOpen(willOpen);
            if (willOpen) {
                setPlusDropdownOpen(false);
                setProfileOpen(false);
            }
            return;
        }

        if (target.closest('#closeNavBtn, #drawerCloseBtn, #drawerOverlay, #drawerBackdrop')) {
            setDrawerOpen(false);
            return;
        }

        if (target.closest('#logoutBtn')) {
            localStorage.removeItem('classioUser');
            localStorage.removeItem('user');
            window.location.href = '../pages/login.html';
            return;
        }

        // Topbar "+" Button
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

        // Profile Button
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

        // Teacher: Open New Assignment Modal
        if (!isStudent && target.closest('#openNewAssignmentBtn, #menuNewAssignmentBtn')) {
            syncClassroomDropdown();
            openModal(newAssignmentModal);
            return;
        }

        // Teacher: Open Evaluate Modal
        const evalBtn = target.closest('.evaluate-btn');
        if (!isStudent && evalBtn) {
            const subId = evalBtn.dataset.subId;
            const sub = loadSubmissions().find((s) => s.id === subId);

            activeSubmissionId = subId || null;
            const student = sub?.studentName || evalBtn.dataset.student || 'Student';
            const assignment = sub?.assignmentTitle || evalBtn.dataset.assignment || 'Assignment';
            activeMaxMarks = Number(sub?.maxMarks || evalBtn.dataset.max || 100);
            const existingMarks = sub?.marks ?? evalBtn.dataset.marks ?? '';
            const existingFeedback = sub?.feedback ?? evalBtn.dataset.feedback ?? '';

            setText('evaluateModalSubtitle', `${student} · ${assignment}`);
            setText('evalMaxLabel', String(activeMaxMarks));

            const marksInput = document.getElementById('evalMarksInput');
            if (marksInput) {
                marksInput.max = String(activeMaxMarks);
                marksInput.min = '0';
                marksInput.value = existingMarks;
            }

            const { feedbackInput, infoBox } = ensureEvaluateExtras();
            if (feedbackInput) feedbackInput.value = existingFeedback;
            if (infoBox) {
                const href = safeHref(sub?.submissionLink);
                const linkPart = href
                    ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener" style="color:#2563eb;text-decoration:underline;font-weight:600;">Open Submitted Link</a>`
                    : escapeHtml(sub?.submissionLink || 'No link provided');
                infoBox.innerHTML = `
                    <div><strong>Submission:</strong> ${linkPart}</div>
                    ${sub?.notes ? `<div style="margin-top:4px;"><strong>Student Notes:</strong> ${escapeHtml(sub.notes)}</div>` : ''}
                `;
            }

            openModal(evaluateModal);
            return;
        }

        // Teacher: Filter submissions from card link
        const viewSubLink = target.closest('.view-submissions-link');
        if (viewSubLink && submissionSearchInput) {
            const assignmentName = viewSubLink.dataset.assignment || '';
            submissionSearchInput.value = assignmentName;
            filterSubmissions();
            document.getElementById('submissionRecords')?.scrollIntoView({ behavior: 'smooth' });
            return;
        }

        // Teacher: Delete Assignment Card (+ linked submissions)
        const deleteCardBtn = target.closest('.card-menu-btn');
        if (!isStudent && deleteCardBtn) {
            const card = deleteCardBtn.closest('.assignment-item-card');
            const id = deleteCardBtn.dataset.deleteAssignment || card?.dataset.id;
            const name = card?.dataset.title || 'this assignment';

            if (card && confirm(`Delete "${name}" and its submission records?`)) {
                saveAssignments(loadAssignments().filter((a) => a.id !== id));
                saveSubmissions(loadSubmissions().filter((s) => s.assignmentId !== id));
                broadcastSync('assignment');
                refreshAll();
                showToast(`Deleted "${name}".`);
            }
            return;
        }

        // Student: Open Submit Assignment Modal
        const openSubmitBtn = target.closest('.open-submit-modal');
        if (isStudent && openSubmitBtn) {
            const id = openSubmitBtn.dataset.id;
            const item = getStudentViewList().find((a) => a.id === id);
            if (item && submitModalBackdrop) {
                const idInput = document.getElementById('modalAssignmentId');
                const linkInput = document.getElementById('submissionLink');
                const notesInput = document.getElementById('submissionNotes');

                if (idInput) idInput.value = item.id;
                if (linkInput) linkInput.value = '';
                if (notesInput) notesInput.value = '';
                setText('modalAssignmentMeta', `${item.title} · ${item.subject} (Due: ${item.dueDate})`);
                openModal(submitModalBackdrop);
            }
            return;
        }

        // Close Modals
        if (
            target.classList.contains('modal-overlay') ||
            target.id === 'submitModalBackdrop' ||
            target.closest('#closeNewAssignmentBtn, #cancelNewAssignmentBtn, #closeEvaluateModalBtn, #cancelEvaluateModalBtn, #closeSubmitModalBtn, #cancelSubmitBtn')
        ) {
            closeAllModals();
            return;
        }

        // Close Dropdowns on Outside Click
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

    // Initial render
    refreshAll();
});