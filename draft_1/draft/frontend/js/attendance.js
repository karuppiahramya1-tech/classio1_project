document.addEventListener('DOMContentLoaded', () => {
    // Shared keys matching classroom.js & assignment.js
    const STORAGE_CLASSROOMS = 'classio_shared_classrooms_v1';
    const STORAGE_ENROLLMENTS = 'classio_shared_enrollments_v1';
    const STORAGE_ATTENDANCE_SESSIONS = 'classio_attendance_sessions';
    const STORAGE_LAST_STUDENT = 'classio_demo_active_student_v1';
    const MIN_ATTENDANCE_TARGET = 75;

    const syncChannel = (() => {
        try {
            return typeof BroadcastChannel !== 'undefined'
                ? new BroadcastChannel('classio_demo_sync')
                : null;
        } catch (_) {
            return null;
        }
    })();

    // Detect which page is active (mutually exclusive)
    const path = window.location.pathname.toLowerCase();
    const isTeacherPage = Boolean(
        document.getElementById('markAttendanceTableBody') ||
        document.getElementById('loadAttendanceForm') ||
        path.includes('/teacher/')
    );
    const isStudentPage = !isTeacherPage && Boolean(
        document.getElementById('subjectAttendanceTable') ||
        document.getElementById('attendanceHistoryTable') ||
        document.body.dataset.page === 'attendance' ||
        path.includes('/student/')
    );

    // Base cumulative stats & student rosters per classroom (Teacher + Sync)
    const DEFAULT_ROSTERS = {
        'Java Programming': [
            { id: 'STU101', name: 'Arun Kumar', baseTotal: 40, baseAttended: 38 },
            { id: 'STU102', name: 'Priya Nair', baseTotal: 40, baseAttended: 35 },
            { id: 'STU103', name: 'Rahul Verma', baseTotal: 40, baseAttended: 29 },
            { id: 'STU104', name: 'Divya Krishnan', baseTotal: 40, baseAttended: 37 },
            { id: 'STU105', name: 'Karthik Raj', baseTotal: 40, baseAttended: 34 }
        ],
        'Database Management': [
            { id: 'STU201', name: 'Sneha Menon', baseTotal: 36, baseAttended: 34 },
            { id: 'STU202', name: 'Vikram Das', baseTotal: 36, baseAttended: 26 },
            { id: 'STU203', name: 'Ananya Iyer', baseTotal: 36, baseAttended: 35 },
            { id: 'STU204', name: 'Rohan Sharma', baseTotal: 36, baseAttended: 30 },
            { id: 'STU205', name: 'Meera Pillai', baseTotal: 36, baseAttended: 32 }
        ],
        'Web Development': [
            { id: 'STU301', name: 'Aditya Rao', baseTotal: 38, baseAttended: 36 },
            { id: 'STU302', name: 'Neha Gupta', baseTotal: 38, baseAttended: 33 },
            { id: 'STU303', name: 'Siddharth Jain', baseTotal: 38, baseAttended: 27 },
            { id: 'STU304', name: 'Kavya Nair', baseTotal: 38, baseAttended: 37 },
            { id: 'STU305', name: 'Harish Kumar', baseTotal: 38, baseAttended: 31 }
        ]
    };

    const FALLBACK_ROSTER = [
        { id: 'STU401', name: 'Arun Kumar', baseTotal: 20, baseAttended: 18 },
        { id: 'STU402', name: 'Priya Nair', baseTotal: 20, baseAttended: 17 },
        { id: 'STU403', name: 'Rahul Verma', baseTotal: 20, baseAttended: 14 },
        { id: 'STU404', name: 'Divya Krishnan', baseTotal: 20, baseAttended: 19 }
    ];

    // ==========================================
    // SHARED HELPERS
    // ==========================================
    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = String(text ?? '');
        return div.innerHTML;
    }

    function setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    function formatPercent(value) {
        return `${Number(value.toFixed(2))}%`;
    }

    function formatReadableDate(iso) {
        if (!iso) return '';
        const d = new Date(`${iso}T00:00:00`);
        if (Number.isNaN(d.getTime())) return iso;
        return d.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    }

    function formatDashDate(iso) {
        if (!iso || !iso.includes('-')) return iso;
        const [y, m, d] = iso.split('-');
        return `${d}-${m}-${y}`;
    }

    function readJson(key, fallback) {
        try {
            const parsed = JSON.parse(localStorage.getItem(key) || 'null');
            return parsed !== null ? parsed : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function broadcastSync(topic = 'attendance') {
        try {
            syncChannel?.postMessage({ topic, at: Date.now() });
        } catch (_) {}
    }

    function loadSavedSessions() {
        const parsed = readJson(STORAGE_ATTENDANCE_SESSIONS, {});
        return parsed && typeof parsed === 'object' ? parsed : {};
    }

    function saveSessions(sessions) {
        localStorage.setItem(STORAGE_ATTENDANCE_SESSIONS, JSON.stringify(sessions));
    }

    function makeStudentId(email) {
        const clean = String(email || '').trim().toLowerCase();
        if (!clean || clean === 'student@classio.learning') return 'STU100';
        let hash = 0;
        for (let i = 0; i < clean.length; i++) {
            hash = ((hash * 31) + clean.charCodeAt(i)) % 499;
        }
        return `STU${String(500 + hash)}`;
    }

    function getRosterForClassroom(classroom) {
        const base = (DEFAULT_ROSTERS[classroom] || FALLBACK_ROSTER).map((s) => ({ ...s }));
        const existingIds = new Set(base.map((s) => s.id));
        const existingNames = new Set(base.map((s) => s.name.trim().toLowerCase()));

        const classrooms = readJson(STORAGE_CLASSROOMS, []);
        const clsObj = Array.isArray(classrooms)
            ? classrooms.find((c) => String(c.title || '').toLowerCase() === String(classroom || '').toLowerCase())
            : null;
        const clsCode = clsObj?.code ? String(clsObj.code).toUpperCase() : '';

        const enrollments = readJson(STORAGE_ENROLLMENTS, []);
        const extraCandidates = [];

        if (Array.isArray(enrollments) && clsCode) {
            enrollments
                .filter((e) => String(e.classCode || '').toUpperCase() === clsCode)
                .forEach((e) => {
                    const email = String(e.studentEmail || 'student@classio.learning').trim().toLowerCase();
                    extraCandidates.push({
                        name: e.studentName || email.split('@')[0] || 'Demo Student',
                        email
                    });
                });
        }

        // Fallback if enrollments haven't been initialized yet (e.g., jumping straight to Attendance)
        if (extraCandidates.length === 0 && localStorage.getItem(STORAGE_ENROLLMENTS) === null) {
            const lastStu = readJson(STORAGE_LAST_STUDENT, null);
            extraCandidates.push({
                name: lastStu?.name || 'Demo Student',
                email: String(lastStu?.email || 'student@classio.learning').trim().toLowerCase()
            });
        }

        extraCandidates.forEach((stu) => {
            const nameKey = stu.name.trim().toLowerCase();
            if (existingNames.has(nameKey)) return;
            const id = makeStudentId(stu.email);
            if (existingIds.has(id)) return;
            existingIds.add(id);
            existingNames.add(nameKey);
            base.unshift({
                id,
                name: stu.name,
                email: stu.email,
                baseTotal: 0,
                baseAttended: 0,
                isSyncedStudent: true
            });
        });

        return base;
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
            setTimeout(() => {
                toast.hidden = true;
            }, 220);
        }, 3200);
    }

    // ==========================================
    // 1. ROLE-SAFE USER PROFILE & SESSION SYNC
    // ==========================================
    function getCurrentUser() {
        const defaultRole = isTeacherPage ? 'Teacher' : 'Student';
        const fallback = {
            name: isTeacherPage ? 'Teacher' : 'Demo Student',
            email: isTeacherPage ? 'teacher@classio.learning' : 'student@classio.learning',
            role: defaultRole
        };

        try {
            const stored = JSON.parse(
                localStorage.getItem('classioUser') || localStorage.getItem('user') || 'null'
            );
            if (stored && (stored.name || stored.email)) {
                const storedRole = String(stored.role || '').toLowerCase();
                const roleMatches =
                    !storedRole ||
                    (isTeacherPage && storedRole === 'teacher') ||
                    (isStudentPage && storedRole === 'student');

                if (roleMatches) {
                    return {
                        name: stored.name || stored.fullName || fallback.name,
                        email: String(stored.email || fallback.email).trim().toLowerCase(),
                        role: defaultRole
                    };
                }
            }
        } catch (_) {}

        return fallback;
    }

    const currentUser = getCurrentUser();

    if (isStudentPage) {
        try {
            localStorage.setItem(
                STORAGE_LAST_STUDENT,
                JSON.stringify({ name: currentUser.name, email: currentUser.email })
            );
        } catch (_) {}
    }

    function syncUserProfileUI() {
        const initial = (currentUser.name || 'U').trim().charAt(0).toUpperCase();

        // Teacher IDs
        setText('profileInitial', initial);
        setText('profileAvatarLarge', initial);
        setText('drawerProfileInitial', initial);

        // Student IDs
        setText('profileAvatarSmall', initial);
        setText('profileAvatar', initial);
        setText('drawerProfileAvatar', initial);

        // Shared IDs
        setText('profileName', currentUser.name);
        setText('drawerProfileName', currentUser.name);
        setText('profileEmail', currentUser.email);
        setText('profileRole', isStudentPage ? `Role: ${currentUser.role}` : currentUser.role);
        setText('drawerProfileRole', isStudentPage ? `${currentUser.role} Account` : currentUser.role);
    }

    // ==========================================
    // 2. SHARED DRAWER, DROPDOWN & LOGOUT CONTROLS
    // ==========================================
    function initSharedNavigation() {
        if (document.body.dataset.navInitialized === 'true') return;
        document.body.dataset.navInitialized = 'true';

        // Supports both teacher (#navDrawer/#drawerOverlay/#menuToggleBtn)
        // and student (#sandwichDrawer/#drawerBackdrop/#drawerToggleBtn)
        const drawer = document.getElementById('navDrawer') || document.getElementById('sandwichDrawer');
        const overlay = document.getElementById('drawerOverlay') || document.getElementById('drawerBackdrop');
        const menuBtn = document.getElementById('menuToggleBtn') || document.getElementById('drawerToggleBtn');
        const plusMenuBtn = document.getElementById('plusMenuBtn');
        const plusDropdown = document.getElementById('plusDropdown');
        const profileBtn = document.getElementById('profileBtn');
        const profileDropdown = document.getElementById('profileDropdown');

        const isTeacherDrawer = drawer?.id === 'navDrawer';

        function isDrawerOpen() {
            if (!drawer) return false;
            return isTeacherDrawer
                ? drawer.classList.contains('open')
                : drawer.classList.contains('active');
        }

        function setDrawerOpen(isOpen) {
            if (!drawer) return;
            if (isTeacherDrawer) {
                drawer.classList.toggle('open', isOpen);
                drawer.setAttribute('aria-hidden', String(!isOpen));
                if (overlay) overlay.hidden = !isOpen;
            } else {
                drawer.classList.toggle('active', isOpen);
                overlay?.classList.toggle('active', isOpen);
            }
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

        document.addEventListener('click', (e) => {
            const target = e.target;

            if (target.closest('#menuToggleBtn, #drawerToggleBtn')) {
                e.stopPropagation();
                const willOpen = !isDrawerOpen();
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
            }
        });
    }

    // ==========================================
    // 3. TEACHER ATTENDANCE MODULE
    // ==========================================
    function initTeacherAttendance() {
        const classroomSelect = document.getElementById('classroomSelect');
        const attendanceDateInput = document.getElementById('attendanceDate');
        const markTableBody = document.getElementById('markAttendanceTableBody');
        const recordsTableBody = document.getElementById('attendanceRecordsTableBody');

        const markSearchInput = document.getElementById('markAttendanceSearch');
        const markSearchBtn = document.getElementById('markAttendanceSearchBtn');
        const recordSearchInput = document.getElementById('recordSearch');
        const recordSearchBtn = document.getElementById('recordSearchBtn');

        function syncClassroomDropdown() {
            if (!classroomSelect) return;
            const prevVal = classroomSelect.value;
            const savedClasses = readJson(STORAGE_CLASSROOMS, null);

            if (Array.isArray(savedClasses) && savedClasses.length > 0) {
                classroomSelect.innerHTML = '';
                savedClasses.forEach((cls) => {
                    if (!cls?.title) return;
                    const opt = document.createElement('option');
                    opt.value = cls.title;
                    opt.textContent = cls.title;
                    classroomSelect.appendChild(opt);
                });

                if (prevVal && [...classroomSelect.options].some((o) => o.value === prevVal)) {
                    classroomSelect.value = prevVal;
                }
            }
        }

        const todayIso = new Date().toISOString().split('T')[0];
        if (attendanceDateInput && !attendanceDateInput.value) {
            attendanceDateInput.value = todayIso;
        }

        syncClassroomDropdown();

        let activeClassroom = classroomSelect?.value || 'Java Programming';
        let activeDate = attendanceDateInput?.value || todayIso;
        let currentSessionStatuses = {};

        function updateSummaryCards() {
            const roster = getRosterForClassroom(activeClassroom);
            const total = roster.length;
            let present = 0;

            roster.forEach((stu) => {
                const status = currentSessionStatuses[stu.id] || 'Present';
                if (status === 'Present') present++;
            });

            const absent = total - present;
            const pct = total > 0 ? ((present / total) * 100).toFixed(1) : '0.0';

            setText('summaryTotal', String(total));
            setText('summaryPresent', String(present));
            setText('summaryAbsent', String(absent));
            setText('summaryPercentage', `${pct}%`);
        }

        function filterMarkTable() {
            const query = (markSearchInput?.value || '').toLowerCase().trim();
            if (!markTableBody) return;

            const rows = Array.from(markTableBody.querySelectorAll('tr:not(.empty-search-row)'));
            let visibleCount = 0;

            rows.forEach((row) => {
                const selectVal = row.querySelector('select')?.value.toLowerCase() || '';
                const matches = !query || row.textContent.toLowerCase().includes(query) || selectVal.includes(query);
                row.hidden = !matches;
                if (matches) visibleCount++;
            });

            let emptyRow = markTableBody.querySelector('.empty-search-row');
            if (visibleCount === 0) {
                if (!emptyRow) {
                    emptyRow = document.createElement('tr');
                    emptyRow.className = 'empty-search-row';
                    emptyRow.innerHTML = `<td colspan="3" style="text-align:center; color:var(--muted); padding:24px;">No students match your search.</td>`;
                    markTableBody.appendChild(emptyRow);
                }
                emptyRow.hidden = false;
            } else if (emptyRow) {
                emptyRow.hidden = true;
            }
        }

        function filterRecordsTable() {
            const query = (recordSearchInput?.value || '').toLowerCase().trim();
            if (!recordsTableBody) return;

            const rows = Array.from(recordsTableBody.querySelectorAll('tr:not(.empty-search-row)'));
            let visibleCount = 0;

            rows.forEach((row) => {
                const matches = !query || row.textContent.toLowerCase().includes(query);
                row.hidden = !matches;
                if (matches) visibleCount++;
            });

            let emptyRow = recordsTableBody.querySelector('.empty-search-row');
            if (visibleCount === 0) {
                if (!emptyRow) {
                    emptyRow = document.createElement('tr');
                    emptyRow.className = 'empty-search-row';
                    emptyRow.innerHTML = `<td colspan="7" style="text-align:center; color:var(--muted); padding:24px;">No attendance records match your search.</td>`;
                    recordsTableBody.appendChild(emptyRow);
                }
                emptyRow.hidden = false;
            } else if (emptyRow) {
                emptyRow.hidden = true;
            }
        }

        function renderMarkAttendanceTable() {
            if (!markTableBody) return;
            const roster = getRosterForClassroom(activeClassroom);
            markTableBody.innerHTML = '';

            setText('activeSessionLabel', `${activeClassroom} · ${formatReadableDate(activeDate)}`);

            roster.forEach((stu) => {
                const status = currentSessionStatuses[stu.id] || 'Present';
                const selectClass = status === 'Absent' ? 'is-absent' : 'is-present';
                const badgeHtml = stu.isSyncedStudent
                    ? ` <small style="display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-weight:700;font-size:0.72rem;">Enrolled</small>`
                    : '';

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${escapeHtml(stu.id)}</strong></td>
                    <td>${escapeHtml(stu.name)}${badgeHtml}</td>
                    <td>
                        <select class="attendance-status-select ${selectClass}" data-student-id="${escapeHtml(stu.id)}" aria-label="Attendance for ${escapeHtml(stu.name)}">
                            <option value="Present" ${status === 'Present' ? 'selected' : ''}>Present</option>
                            <option value="Absent" ${status === 'Absent' ? 'selected' : ''}>Absent</option>
                        </select>
                    </td>
                `;
                markTableBody.appendChild(tr);
            });

            updateSummaryCards();
            filterMarkTable();
        }

        function renderCumulativeRecordsTable() {
            if (!recordsTableBody) return;
            const roster = getRosterForClassroom(activeClassroom);
            const sessions = loadSavedSessions();
            const classSessions = sessions[activeClassroom] || {};
            const savedDates = Object.keys(classSessions);

            setText(
                'recordsSubtitle',
                `Cumulative attendance breakdown for ${activeClassroom} (${savedDates.length} newly recorded session${savedDates.length === 1 ? '' : 's'}).`
            );
            recordsTableBody.innerHTML = '';

            roster.forEach((stu) => {
                let extraTotal = 0;
                let extraAttended = 0;

                savedDates.forEach((dateKey) => {
                    const record = classSessions[dateKey];
                    if (record && record[stu.id]) {
                        extraTotal++;
                        if (record[stu.id] === 'Present') extraAttended++;
                    }
                });

                const totalClasses = stu.baseTotal + extraTotal;
                const attended = stu.baseAttended + extraAttended;
                const absent = totalClasses - attended;
                const hasData = totalClasses > 0;
                const pctNum = hasData ? (attended / totalClasses) * 100 : 0;
                const pctLabel = hasData ? `${pctNum.toFixed(1)}%` : '—';
                const badgeClass = !hasData
                    ? 'submitted-pill'
                    : pctNum < MIN_ATTENDANCE_TARGET
                        ? 'pending-pill'
                        : 'evaluated-pill';
                const badgeText = !hasData
                    ? 'No Sessions'
                    : pctNum < MIN_ATTENDANCE_TARGET
                        ? 'Low Attendance'
                        : 'Good Standing';

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td><strong>${escapeHtml(stu.id)}</strong></td>
                    <td>${escapeHtml(stu.name)}</td>
                    <td>${totalClasses}</td>
                    <td>${attended}</td>
                    <td>${absent}</td>
                    <td><strong>${pctLabel}</strong></td>
                    <td><span class="status-pill ${badgeClass}">${badgeText}</span></td>
                `;
                recordsTableBody.appendChild(tr);
            });

            filterRecordsTable();
        }

        function loadSession(classroom, dateStr) {
            activeClassroom = classroom;
            activeDate = dateStr;

            const roster = getRosterForClassroom(classroom);
            const sessions = loadSavedSessions();
            const existingRecord = sessions[classroom]?.[dateStr] || null;

            currentSessionStatuses = {};
            roster.forEach((stu) => {
                currentSessionStatuses[stu.id] = existingRecord?.[stu.id] || 'Present';
            });

            renderMarkAttendanceTable();
            renderCumulativeRecordsTable();
        }

        function handleCrossTabUpdate(key) {
            if (key === STORAGE_CLASSROOMS || key === STORAGE_ENROLLMENTS || key === STORAGE_LAST_STUDENT) {
                syncClassroomDropdown();
                const roster = getRosterForClassroom(activeClassroom);
                roster.forEach((stu) => {
                    if (!currentSessionStatuses[stu.id]) {
                        currentSessionStatuses[stu.id] = 'Present';
                    }
                });
                renderMarkAttendanceTable();
                renderCumulativeRecordsTable();
            } else if (key === STORAGE_ATTENDANCE_SESSIONS) {
                renderCumulativeRecordsTable();
            }
        }

        markSearchInput?.addEventListener('input', filterMarkTable);
        markSearchBtn?.addEventListener('click', filterMarkTable);
        recordSearchInput?.addEventListener('input', filterRecordsTable);
        recordSearchBtn?.addEventListener('click', filterRecordsTable);

        document.getElementById('loadAttendanceForm')?.addEventListener('submit', (e) => {
            e.preventDefault();
            const selectedClass = classroomSelect?.value || '';
            const selectedDate = attendanceDateInput?.value || '';

            if (!selectedClass || !selectedDate) {
                showToast('Please select both a classroom and a date.', true);
                return;
            }

            loadSession(selectedClass, selectedDate);
            showToast(`Loaded ${selectedClass} for ${formatReadableDate(selectedDate)}`);
        });

        markTableBody?.addEventListener('change', (e) => {
            const select = e.target.closest('.attendance-status-select');
            if (!select) return;

            const studentId = select.dataset.studentId;
            const val = select.value;
            currentSessionStatuses[studentId] = val;

            select.classList.toggle('is-present', val === 'Present');
            select.classList.toggle('is-absent', val === 'Absent');
            updateSummaryCards();
        });

        document.getElementById('markAllPresentBtn')?.addEventListener('click', () => {
            const roster = getRosterForClassroom(activeClassroom);
            roster.forEach((stu) => {
                currentSessionStatuses[stu.id] = 'Present';
            });
            renderMarkAttendanceTable();
            showToast('Marked all students as Present.');
        });

        document.getElementById('saveAttendanceBtn')?.addEventListener('click', () => {
            const sessions = loadSavedSessions();
            if (!sessions[activeClassroom]) {
                sessions[activeClassroom] = {};
            }

            const roster = getRosterForClassroom(activeClassroom);
            const record = {};
            roster.forEach((stu) => {
                record[stu.id] = currentSessionStatuses[stu.id] || 'Present';
            });

            sessions[activeClassroom][activeDate] = record;
            saveSessions(sessions);
            broadcastSync('attendance');
            renderCumulativeRecordsTable();
            showToast(`Attendance saved for ${activeClassroom} (${formatReadableDate(activeDate)}) — synced to Student!`);
        });

        window.addEventListener('storage', (e) => handleCrossTabUpdate(e.key));
        if (syncChannel) {
            syncChannel.onmessage = () => {
                syncClassroomDropdown();
                const roster = getRosterForClassroom(activeClassroom);
                roster.forEach((stu) => {
                    if (!currentSessionStatuses[stu.id]) currentSessionStatuses[stu.id] = 'Present';
                });
                renderMarkAttendanceTable();
                renderCumulativeRecordsTable();
            };
        }

        loadSession(activeClassroom, activeDate);
    }

    // ==========================================
    // 4. STUDENT ATTENDANCE MODULE
    // ==========================================
    function initStudentAttendance() {
        const subjectTableBody = document.querySelector('#subjectAttendanceTable tbody');
        const historyTableBody = document.querySelector('#attendanceHistoryTable tbody');
        const filterChips = document.querySelectorAll('.filter-chip');
        const subjectSelect = document.getElementById('subjectFilter');
        const emptyState = document.getElementById('historyEmptyState');
        const countLabel = document.getElementById('historyCountLabel');

        let activeStatus = 'all';

        // Snapshot original base HTML rows ONCE so live refreshes never duplicate or double-count
        const baseSubjectTemplate = subjectTableBody?.querySelector('tr')?.cloneNode(true) || null;
        const baseSubjectSnapshots = Array.from(subjectTableBody?.querySelectorAll('tr') || []).map((row) => ({
            subject: row.dataset.subject || row.querySelector('td')?.textContent?.trim() || '',
            total: Number(row.dataset.total || 0),
            attended: Number(row.dataset.attended || 0),
            html: row.innerHTML
        }));

        function ensureSubjectFilterOption(subject) {
            if (!subjectSelect || !subject) return;
            const exists = Array.from(subjectSelect.options).some(
                (opt) => opt.value.toLowerCase() === subject.toLowerCase()
            );
            if (!exists) {
                const opt = document.createElement('option');
                opt.value = subject;
                opt.textContent = subject;
                subjectSelect.appendChild(opt);
            }
        }

        function resetToBaseState() {
            if (subjectTableBody && baseSubjectSnapshots.length > 0) {
                subjectTableBody.innerHTML = '';
                baseSubjectSnapshots.forEach((snap) => {
                    const tr = document.createElement('tr');
                    tr.dataset.subject = snap.subject;
                    tr.dataset.total = String(snap.total);
                    tr.dataset.attended = String(snap.attended);
                    tr.innerHTML = snap.html;
                    subjectTableBody.appendChild(tr);
                });
            }

            if (historyTableBody) {
                historyTableBody.querySelectorAll('tr[data-synced="true"]').forEach((r) => r.remove());
            }
        }

        function mergeTeacherSavedSessionsForStudent() {
            const sessions = loadSavedSessions();
            const studentNameLower = (currentUser.name || '').trim().toLowerCase();
            const studentEmailLower = (currentUser.email || '').trim().toLowerCase();
            const myStudentId = makeStudentId(studentEmailLower);

            if (!Object.keys(sessions).length) return;

            Object.entries(sessions).forEach(([subject, dateRecords]) => {
                if (!dateRecords || typeof dateRecords !== 'object') return;
                const roster = getRosterForClassroom(subject);
                const matchedStu = roster.find(
                    (s) =>
                        s.id === myStudentId ||
                        (studentEmailLower && s.email?.toLowerCase() === studentEmailLower) ||
                        (studentNameLower && s.name.trim().toLowerCase() === studentNameLower)
                );
                const lookupId = matchedStu ? matchedStu.id : myStudentId;

                let extraTotal = 0;
                let extraAttended = 0;

                // Sort ascending and prepend so the NEWEST session ends up at the top
                Object.entries(dateRecords)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .forEach(([isoDate, statusMap]) => {
                        const status = statusMap?.[lookupId];
                        if (!status) return;

                        extraTotal++;
                        if (status === 'Present') extraAttended++;

                        if (historyTableBody) {
                            const statusLower = status.toLowerCase();
                            const tr = document.createElement('tr');
                            tr.dataset.subject = subject;
                            tr.dataset.status = statusLower;
                            tr.dataset.synced = 'true';
                            tr.innerHTML = `
                                <td class="date-cell">${escapeHtml(formatDashDate(isoDate))}</td>
                                <td class="subject-cell">${escapeHtml(subject)}</td>
                                <td><span class="status-badge ${statusLower}">${escapeHtml(status)}</span></td>
                            `;
                            historyTableBody.prepend(tr);
                        }
                    });

                if (extraTotal > 0 && subjectTableBody) {
                    ensureSubjectFilterOption(subject);

                    let row = Array.from(subjectTableBody.querySelectorAll('tr')).find(
                        (r) => (r.dataset.subject || '').toLowerCase() === subject.toLowerCase()
                    );

                    if (row) {
                        row.dataset.total = String(Number(row.dataset.total || 0) + extraTotal);
                        row.dataset.attended = String(Number(row.dataset.attended || 0) + extraAttended);
                    } else if (baseSubjectTemplate) {
                        // Dynamically show newly created classrooms once Teacher records attendance
                        row = baseSubjectTemplate.cloneNode(true);
                        row.dataset.subject = subject;
                        row.dataset.total = String(extraTotal);
                        row.dataset.attended = String(extraAttended);
                        const firstCell = row.querySelector('td');
                        if (firstCell) firstCell.textContent = subject;
                        subjectTableBody.appendChild(row);
                    }
                }
            });
        }

        function updateStudentSummary() {
            const subjectRows = document.querySelectorAll('#subjectAttendanceTable tbody tr');
            if (!subjectRows.length) return;

            let totalClasses = 0;
            let totalAttended = 0;
            let flaggedSubjects = 0;

            subjectRows.forEach((row) => {
                const total = Number(row.dataset.total || 0);
                const attended = Number(row.dataset.attended || 0);
                const missed = Math.max(0, total - attended);
                const pct = total > 0 ? (attended / total) * 100 : 0;

                totalClasses += total;
                totalAttended += attended;

                if (pct <= MIN_ATTENDANCE_TARGET) flaggedSubjects++;

                const cells = row.querySelectorAll('td');
                if (cells[1]) cells[1].textContent = String(total);
                if (cells[2]) cells[2].textContent = String(attended);
                if (cells[3]) cells[3].textContent = String(missed);

                const bar = row.querySelector('.progress-fill');
                const pctLabel = row.querySelector('.progress-cell strong');
                const badge = row.querySelector('.status-badge');

                if (bar) {
                    bar.style.width = `${Math.min(100, pct)}%`;
                    bar.classList.toggle('is-warning', pct <= MIN_ATTENDANCE_TARGET);
                }
                if (pctLabel) {
                    pctLabel.textContent = formatPercent(pct);
                }
                if (badge) {
                    badge.classList.remove('on-track', 'borderline', 'absent');
                    if (pct < MIN_ATTENDANCE_TARGET) {
                        badge.classList.add('absent');
                        badge.textContent = 'Low';
                    } else if (pct === MIN_ATTENDANCE_TARGET) {
                        badge.classList.add('borderline');
                        badge.textContent = 'Borderline';
                    } else {
                        badge.classList.add('on-track');
                        badge.textContent = 'On Track';
                    }
                }
            });

            const totalMissed = Math.max(0, totalClasses - totalAttended);
            const overallPct = totalClasses > 0 ? (totalAttended / totalClasses) * 100 : 0;

            setText('totalClassesCount', String(totalClasses));
            setText('attendedClassesCount', String(totalAttended));
            setText('missedClassesCount', String(totalMissed));
            setText('overallPercentage', formatPercent(overallPct));

            const standingEl = document.getElementById('overallStanding');
            if (standingEl) {
                standingEl.textContent = overallPct >= MIN_ATTENDANCE_TARGET ? 'On Track' : 'Below Target';
                standingEl.classList.toggle('is-warning', overallPct < MIN_ATTENDANCE_TARGET);
            }

            const marginEl = document.getElementById('overallMarginNote');
            if (marginEl) {
                const targetRatio = MIN_ATTENDANCE_TARGET / 100;
                if (overallPct >= MIN_ATTENDANCE_TARGET) {
                    const canMiss = Math.floor((totalAttended - targetRatio * totalClasses) / targetRatio);
                    marginEl.textContent =
                        canMiss > 0 ? `Can miss ${canMiss} more safely` : 'Do not miss next class';
                } else {
                    const needed = Math.ceil(
                        (targetRatio * totalClasses - totalAttended) / (1 - targetRatio)
                    );
                    marginEl.textContent = `Attend next ${needed} to reach ${MIN_ATTENDANCE_TARGET}%`;
                }
            }

            const alertEl = document.getElementById('subjectAlertCount');
            if (alertEl) {
                alertEl.textContent =
                    flaggedSubjects > 0
                        ? `${flaggedSubjects} subject${flaggedSubjects > 1 ? 's' : ''} at or below ${MIN_ATTENDANCE_TARGET}%`
                        : `All subjects above ${MIN_ATTENDANCE_TARGET}%`;
            }
        }

        function applyHistoryFilters() {
            if (!historyTableBody) return;
            const historyRows = historyTableBody.querySelectorAll('tr');
            const selectedSubject = (subjectSelect?.value || 'all').toLowerCase();
            let visibleCount = 0;

            historyRows.forEach((row) => {
                const rowStatus = (row.dataset.status || '').toLowerCase();
                const rowSubject = (row.dataset.subject || '').toLowerCase();
                const matchStatus = activeStatus === 'all' || rowStatus === activeStatus;
                const matchSubject = selectedSubject === 'all' || rowSubject === selectedSubject;
                const shouldShow = matchStatus && matchSubject;

                row.hidden = !shouldShow;
                if (shouldShow) visibleCount++;
            });

            if (countLabel) {
                countLabel.textContent = `Showing ${visibleCount} record${visibleCount === 1 ? '' : 's'}`;
            }
            if (emptyState) {
                emptyState.hidden = visibleCount > 0;
            }
        }

        function refreshStudentAttendance() {
            resetToBaseState();
            mergeTeacherSavedSessionsForStudent();
            updateStudentSummary();
            applyHistoryFilters();
        }

        filterChips.forEach((chip) => {
            chip.addEventListener('click', () => {
                activeStatus = (chip.dataset.statusFilter || 'all').toLowerCase();
                filterChips.forEach((btn) => btn.classList.toggle('active', btn === chip));
                applyHistoryFilters();
            });
        });

        subjectSelect?.addEventListener('change', applyHistoryFilters);

        window.addEventListener('storage', (e) => {
            if (e.key === STORAGE_ATTENDANCE_SESSIONS || e.key === STORAGE_CLASSROOMS) {
                refreshStudentAttendance();
            }
        });
        if (syncChannel) {
            syncChannel.onmessage = () => refreshStudentAttendance();
        }

        refreshStudentAttendance();
    }

    // ==========================================
    // BOOTSTRAP
    // ==========================================
    syncUserProfileUI();
    initSharedNavigation();

    if (isTeacherPage) {
        initTeacherAttendance();
    }
    if (isStudentPage) {
        initStudentAttendance();
    }
});