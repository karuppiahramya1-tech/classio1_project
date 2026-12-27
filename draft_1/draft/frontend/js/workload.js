document.addEventListener('DOMContentLoaded', () => {
    const STORAGE_ASSIGNMENTS = 'classio_student_assignments';
    const STORAGE_DEPENDENCIES = 'classio_task_dependencies';
    const STORAGE_RECOVERY = 'classio_shared_recovery_v1';

    const syncChannel = (() => {
        try {
            return typeof BroadcastChannel !== 'undefined'
                ? new BroadcastChannel('classio_demo_sync')
                : null;
        } catch (_) {
            return null;
        }
    })();

    // Matches default student-assignments.js seed so both pages stay aligned
    // Hardcoded marks removed (null) so no fake graded percentages are assumed
    const DEFAULT_ASSIGNMENTS = [
        {
            id: 'asg-101',
            title: 'Exception Handling & Custom Exceptions',
            subject: 'Java Programming',
            topic: 'Try-Catch & Custom Classes',
            dueDate: '2026-12-28',
            priority: 'High',
            maxMarks: 20,
            description: 'Build a banking transaction validator using checked and unchecked custom exceptions.',
            status: 'pending'
        },
        {
            id: 'asg-102',
            title: 'Normalization & BCNF Lab Sheet',
            subject: 'Database Management',
            topic: '1NF to BCNF Decomposition',
            dueDate: '2026-12-29',
            priority: 'High',
            maxMarks: 20,
            description: 'Normalize the supplied university schema and justify each functional dependency.',
            status: 'pending'
        },
        {
            id: 'asg-103',
            title: 'Responsive Portfolio Grid Layout',
            subject: 'Web Development',
            topic: 'CSS Grid & Flexbox',
            dueDate: '2027-01-03',
            priority: 'Medium',
            maxMarks: 25,
            description: 'Create a mobile-first three-section portfolio layout using semantic HTML and CSS Grid.',
            status: 'pending'
        },
        {
            id: 'asg-104',
            title: 'A* Search Pathfinding Report',
            subject: 'Artificial Intelligence',
            topic: 'Heuristic Search',
            dueDate: '2026-12-21',
            submittedDate: '2026-12-20',
            maxMarks: 20,
            description: 'Compare BFS, DFS, and A* performance across three maze layouts.',
            status: 'submitted'
        },
        {
            id: 'asg-105',
            title: 'Collections Framework Mini-Project',
            subject: 'Java Programming',
            topic: 'HashMap & PriorityQueue',
            dueDate: '2026-12-19',
            submittedDate: '2026-12-19',
            maxMarks: 25,
            description: 'Implement a priority-based task scheduler using Java Collections.',
            status: 'submitted'
        },
        {
            id: 'asg-106',
            title: 'ER Diagram & Relational Schema',
            subject: 'Database Management',
            topic: 'Entity-Relationship Modeling',
            dueDate: '2026-12-10',
            submittedDate: '2026-12-09',
            marks: null,
            maxMarks: 20,
            status: 'evaluated'
        },
        {
            id: 'asg-107',
            title: 'Semantic HTML5 & Accessibility Audit',
            subject: 'Web Development',
            topic: 'ARIA & Landmark Roles',
            dueDate: '2026-12-05',
            submittedDate: '2026-12-05',
            marks: null,
            maxMarks: 20,
            status: 'evaluated'
        }
    ];

    const DEFAULT_DEPENDENCIES = [
        {
            id: 'dep-web',
            title: 'Web Development Project',
            subject: 'Web Development',
            note: 'Complete the semantic HTML structure before styling with CSS and wiring DOM interactivity.',
            steps: [
                { id: 'w1', label: 'HTML Structure & Landmarks', dependsOn: null, done: false },
                { id: 'w2', label: 'Responsive CSS Grid Styling', dependsOn: 'w1', done: false },
                { id: 'w3', label: 'JavaScript Interactivity & Validation', dependsOn: 'w2', done: false }
            ]
        },
        {
            id: 'dep-dbms',
            title: 'Database Normalization Lab',
            subject: 'Database Management',
            note: 'Identify functional dependencies accurately before decomposing tables and writing SQL.',
            steps: [
                { id: 'd1', label: 'List Functional Dependencies & Keys', dependsOn: null, done: false },
                { id: 'd2', label: 'Decompose Schema to 3NF / BCNF', dependsOn: 'd1', done: false },
                { id: 'd3', label: 'Verify Lossless Join & SQL Script', dependsOn: 'd2', done: false }
            ]
        }
    ];

    const PRIORITY_RANK = { High: 1, Medium: 2, Low: 3 };

    // ==========================================
    // HELPERS
    // ==========================================
    function escapeHtml(text) {
        return String(text ?? '').replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[ch]));
    }

    function setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    }

    function readJson(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function getStatus(item) {
        return String(item?.status || 'pending').toLowerCase();
    }

    function hasNumericMarks(item) {
        if (!item || item.marks === null || item.marks === undefined || item.marks === '') return false;
        const marks = Number(item.marks);
        const max = Number(item.maxMarks);
        return Number.isFinite(marks) && Number.isFinite(max) && max > 0;
    }

    function getTodayMidnight() {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    function parseIsoDate(iso) {
        if (!iso) return null;
        const match = String(iso).match(/^(\d{4}-\d{2}-\d{2})/);
        if (match) {
            const d = new Date(`${match[1]}T00:00:00`);
            return Number.isNaN(d.getTime()) ? null : d;
        }
        const fallback = new Date(iso);
        return Number.isNaN(fallback.getTime()) ? null : fallback;
    }

    function getDaysUntil(iso) {
        const target = parseIsoDate(iso);
        if (!target) return null;
        const msPerDay = 1000 * 60 * 60 * 24;
        return Math.round((target - getTodayMidnight()) / msPerDay);
    }

    function formatShortDate(iso) {
        const d = parseIsoDate(iso);
        if (!d) return iso || '—';
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function formatDayMonth(iso) {
        const d = parseIsoDate(iso);
        if (!d) return iso || '—';
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
    }

    function getCountdownInfo(item) {
        if (getStatus(item) !== 'pending') {
            return { label: 'Completed', cls: 'on-track' };
        }
        const days = getDaysUntil(item.dueDate);
        if (days === null) return { label: 'No date', cls: 'borderline' };
        if (days < 0) {
            const abs = Math.abs(days);
            return { label: `${abs} day${abs === 1 ? '' : 's'} overdue`, cls: 'absent' };
        }
        if (days === 0) return { label: 'Due today', cls: 'absent' };
        if (days === 1) return { label: 'Due tomorrow', cls: 'borderline' };
        if (days <= 7) return { label: `In ${days} days`, cls: 'borderline' };
        return { label: `In ${days} days`, cls: 'on-track' };
    }

    function broadcastSync(topic = 'workload') {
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
            setTimeout(() => {
                toast.hidden = true;
            }, 220);
        }, 3200);
    }

    // ==========================================
    // STORAGE LOADERS
    // ==========================================
    function loadAssignments() {
        const saved = readJson(STORAGE_ASSIGNMENTS, null);
        if (Array.isArray(saved)) return saved;
        return DEFAULT_ASSIGNMENTS.map((a) => ({ ...a }));
    }

    function loadDependencies() {
        const saved = readJson(STORAGE_DEPENDENCIES, null);
        if (Array.isArray(saved)) return saved;
        try {
            localStorage.setItem(STORAGE_DEPENDENCIES, JSON.stringify(DEFAULT_DEPENDENCIES));
        } catch (_) {}
        return JSON.parse(JSON.stringify(DEFAULT_DEPENDENCIES));
    }

    function saveDependencies(list) {
        try {
            localStorage.setItem(STORAGE_DEPENDENCIES, JSON.stringify(list));
        } catch (_) {}
        broadcastSync('workload');
    }

    // Reads real student quiz attempts (<80%) from Learning Recovery — zero fake percentages
    function loadWeakRecoveryTopics() {
        const saved = readJson(STORAGE_RECOVERY, null);
        if (!saved || typeof saved !== 'object') return [];

        const weak = [];
        const seen = new Set();

        if (Array.isArray(saved.topics)) {
            saved.topics.forEach((t) => {
                if (!t || Number(t.attempts) <= 0 || t.score === null || t.score === undefined) return;
                const pct = Number(t.score);
                if (Number.isFinite(pct) && pct < 80) {
                    const key = String(t.id || t.title || '').toLowerCase();
                    if (!seen.has(key)) {
                        seen.add(key);
                        weak.push({
                            title: t.title || t.name || 'Topic',
                            subject: t.subject || 'General',
                            pct: Math.round(pct)
                        });
                    }
                }
            });
        } else if (saved.resultsByTopic && typeof saved.resultsByTopic === 'object') {
            Object.values(saved.resultsByTopic).forEach((stat) => {
                if (!stat || Number(stat.attempts) <= 0 || stat.bestPct === null || stat.bestPct === undefined) return;
                const pct = Number(stat.bestPct);
                if (Number.isFinite(pct) && pct < 80) {
                    const key = String(stat.topicName || stat.topicId || '').toLowerCase();
                    if (!seen.has(key)) {
                        seen.add(key);
                        weak.push({
                            title: stat.topicName || 'Topic',
                            subject: stat.subject || 'General',
                            pct: Math.round(pct)
                        });
                    }
                }
            });
        }

        return weak.sort((a, b) => a.pct - b.pct);
    }

    let assignments = loadAssignments();
    let dependencies = loadDependencies();

    // ==========================================
    // 1. ROLE-SAFE PROFILE SYNC
    // ==========================================
    function loadProfileDisplay() {
        let storedUser = null;
        if (window.ClassIOAuth?.getActiveUser) {
            storedUser = window.ClassIOAuth.getActiveUser('student');
        } else {
            const candidate = readJson('classioUser', null) || readJson('user', null);
            const roleLower = String(candidate?.role || '').toLowerCase();
            if (candidate && (!roleLower || roleLower.includes('student'))) {
                storedUser = candidate;
            }
        }

        if (storedUser && storedUser.name) {
            const name = String(storedUser.name).trim();
            const role = String(storedUser.role || 'Student').trim();
            const email = String(storedUser.email || 'student@classio.learning').trim();
            const initial = name.charAt(0).toUpperCase() || 'S';

            setText('profileInitial', initial);
            setText('profileAvatarLarge', initial);
            setText('profileName', name);
            setText('profileRole', role);
            setText('profileEmail', email);

            setText('drawerProfileInitial', initial);
            setText('drawerProfileName', name);
            setText('drawerProfileRole', /account$/i.test(role) ? role : `${role} Account`);
        }
    }

    // ==========================================
    // 2. DRAWER & PROFILE DROPDOWN
    // ==========================================
    const navDrawer = document.getElementById('navDrawer');
    const drawerOverlay = document.getElementById('drawerOverlay');
    const menuBtn = document.getElementById('menuToggleBtn');
    const profileBtn = document.getElementById('profileBtn');
    const profileDropdown = document.getElementById('profileDropdown');

    function setDrawerOpen(isOpen) {
        if (!navDrawer || !drawerOverlay) return;
        navDrawer.classList.toggle('open', isOpen);
        navDrawer.setAttribute('aria-hidden', String(!isOpen));
        drawerOverlay.hidden = !isOpen;
        document.body.classList.toggle('drawer-open', isOpen);
        menuBtn?.setAttribute('aria-expanded', String(isOpen));
    }

    function setProfileOpen(isOpen) {
        if (!profileDropdown) return;
        profileDropdown.hidden = !isOpen;
        profileBtn?.setAttribute('aria-expanded', String(isOpen));
    }

    // ==========================================
    // 3. WORKLOAD ANALYSIS ENGINE
    // ==========================================
    function findDeadlineOverlaps(pendingList) {
        const sorted = [...pendingList]
            .filter((a) => parseIsoDate(a.dueDate))
            .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));

        const overlaps = [];
        for (let i = 0; i < sorted.length - 1; i++) {
            const d1 = parseIsoDate(sorted[i].dueDate);
            const d2 = parseIsoDate(sorted[i + 1].dueDate);
            const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
            if (diffDays >= 0 && diffDays <= 3) {
                overlaps.push({
                    first: sorted[i],
                    second: sorted[i + 1],
                    gapDays: diffDays
                });
            }
        }
        return overlaps;
    }

    function analyzeWorkload() {
        const pending = assignments
            .filter((a) => getStatus(a) === 'pending')
            .sort((a, b) => {
                const dateCmp = String(a.dueDate || '9999-12-31').localeCompare(String(b.dueDate || '9999-12-31'));
                if (dateCmp !== 0) return dateCmp;
                return (PRIORITY_RANK[a.priority] || 3) - (PRIORITY_RANK[b.priority] || 3);
            });

        const completed = assignments.filter((a) => {
            const st = getStatus(a);
            return st === 'submitted' || st === 'evaluated';
        });
        const overdue = pending.filter((a) => {
            const days = getDaysUntil(a.dueDate);
            return days !== null && days < 0;
        });
        const dueNext7 = pending.filter((a) => {
            const days = getDaysUntil(a.dueDate);
            return days !== null && days >= 0 && days <= 7;
        });
        const highPriorityPending = pending.filter((a) => a.priority === 'High');
        const overlaps = findDeadlineOverlaps(pending);

        // Compute transparent 0-100 pressure score
        const rawScore =
            pending.length * 14 +
            dueNext7.length * 15 +
            highPriorityPending.length * 10 +
            overlaps.length * 18 +
            overdue.length * 22;
        const pressureScore = pending.length === 0 ? 0 : Math.min(100, rawScore);

        let level = 'Balanced';
        let statusTag = 'On track';
        let levelClass = 'is-balanced';
        let summaryTitle = 'Balanced Workload';
        let summaryDesc = 'Your deadlines are well spaced right now. Keep a steady pace and review completed feedback early.';

        if (overdue.length > 0 || overlaps.length >= 1 || dueNext7.length >= 3 || pressureScore >= 70) {
            level = 'High';
            statusTag = overdue.length > 0 ? `${overdue.length} overdue` : 'Overlap detected';
            levelClass = 'is-high';
            summaryTitle = 'High Workload Pressure';
            summaryDesc =
                overlaps.length > 0
                    ? `You have ${overlaps.length} tight deadline cluster${overlaps.length === 1 ? '' : 's'} due within 3 days. Start high-priority submissions immediately to prevent last-minute overload.`
                    : 'Multiple urgent or overdue deadlines are competing for your study window. Focus on the top tasks first.';
        } else if (dueNext7.length >= 2 || pending.length >= 3 || pressureScore >= 38) {
            level = 'Moderate';
            statusTag = `${pending.length} active`;
            levelClass = 'is-moderate';
            summaryTitle = 'Moderate Workload';
            summaryDesc = 'Several assignments are queued ahead. Splitting complex tasks into smaller milestones will keep you clear of congestion.';
        }

        return {
            pending,
            completed,
            overdue,
            dueNext7,
            highPriorityPending,
            overlaps,
            pressureScore,
            level,
            statusTag,
            levelClass,
            summaryTitle,
            summaryDesc
        };
    }

    // ==========================================
    // 4. RENDERERS
    // ==========================================
    function renderKPIsAndStatus(stats) {
        const total = assignments.length;
        const completionPct = total > 0 ? Math.round((stats.completed.length / total) * 100) : 0;

        setText('kpiTotalTasks', String(total));
        setText('kpiTotalNote', `${new Set(assignments.map((a) => a.subject).filter(Boolean)).size} subjects tracked`);
        setText('kpiPendingTasks', String(stats.pending.length));
        setText(
            'kpiPendingNote',
            stats.highPriorityPending.length > 0
                ? `${stats.highPriorityPending.length} high priority`
                : 'No high-priority backlog'
        );
        setText('kpiCompletedTasks', String(stats.completed.length));
        setText('kpiCompletionNote', `${completionPct}% completed overall`);
        setText('kpiUpcomingDeadlines', String(stats.dueNext7.length));
        setText(
            'kpiUpcomingNote',
            stats.overdue.length > 0
                ? `${stats.overdue.length} overdue item${stats.overdue.length === 1 ? '' : 's'}`
                : 'Immediate 7-day window'
        );

        // Hero badge
        setText('workloadLevelValue', stats.level);
        const heroStatus = document.getElementById('workloadLevelStatus');
        if (heroStatus) {
            heroStatus.textContent = stats.statusTag;
            heroStatus.classList.toggle('is-warning', stats.levelClass !== 'is-balanced');
        }

        // Status Panel
        const panel = document.getElementById('workloadStatusPanel');
        if (panel) {
            panel.classList.remove('is-high', 'is-moderate', 'is-balanced');
            panel.classList.add(stats.levelClass);
        }

        setText('workloadPressureBadge', `${stats.level} Pressure`);
        setText('workloadStatusTitle', stats.summaryTitle);
        setText('workloadStatusDesc', stats.summaryDesc);
        setText('workloadPressurePct', `${stats.pressureScore}%`);

        const fill = document.getElementById('workloadPressureFill');
        const bar = document.getElementById('workloadPressureBar');
        if (fill) {
            fill.style.width = `${stats.pressureScore}%`;
            fill.classList.toggle('is-warning', stats.levelClass !== 'is-balanced');
        }
        if (bar) bar.setAttribute('aria-valuenow', String(stats.pressureScore));

        // Overlap chips
        const overlapWrap = document.getElementById('workloadOverlapList');
        if (overlapWrap) {
            if (stats.overlaps.length === 0 && stats.overdue.length === 0) {
                overlapWrap.innerHTML = `<span class="overlap-chip is-clear">No deadline collisions detected within a 3-day window.</span>`;
            } else {
                const chips = [];
                stats.overdue.forEach((a) => {
                    chips.push(
                        `<span class="overlap-chip is-danger">Overdue: ${escapeHtml(a.subject)} (${escapeHtml(formatDayMonth(a.dueDate))})</span>`
                    );
                });
                stats.overlaps.forEach((o) => {
                    const gapLabel =
                        o.gapDays === 0
                            ? 'same day'
                            : `${o.gapDays} day${o.gapDays === 1 ? '' : 's'} apart`;
                    chips.push(
                        `<span class="overlap-chip">Overlap: ${escapeHtml(o.first.subject)} (${escapeHtml(formatDayMonth(o.first.dueDate))}) &amp; ${escapeHtml(o.second.subject)} (${escapeHtml(formatDayMonth(o.second.dueDate))}) — ${gapLabel}</span>`
                    );
                });
                overlapWrap.innerHTML = chips.join('');
            }
        }
    }

    function renderPriorityTasks(stats) {
        const grid = document.getElementById('priorityTasksGrid');
        const emptyEl = document.getElementById('priorityEmptyState');
        if (!grid) return;

        setText(
            'priorityTasksMeta',
            `${stats.pending.length} pending task${stats.pending.length === 1 ? '' : 's'}`
        );

        grid.innerHTML = '';

        if (stats.pending.length === 0) {
            grid.hidden = true;
            if (emptyEl) emptyEl.hidden = false;
            return;
        }

        grid.hidden = false;
        if (emptyEl) emptyEl.hidden = true;

        stats.pending.slice(0, 6).forEach((item) => {
            const countdown = getCountdownInfo(item);
            const priorityClass =
                item.priority === 'High'
                    ? 'is-high'
                    : item.priority === 'Medium'
                      ? 'is-medium'
                      : 'is-low';
            const pillClass =
                item.priority === 'High'
                    ? 'pending-pill'
                    : item.priority === 'Medium'
                      ? 'submitted-pill'
                      : 'evaluated-pill';

            const card = document.createElement('article');
            card.className = `priority-card ${priorityClass}`;
            card.innerHTML = `
                <div class="priority-card-top">
                    <span class="status-pill ${pillClass}">${escapeHtml(item.priority || 'Normal')} Priority</span>
                    <span class="status-badge ${countdown.cls}">${escapeHtml(countdown.label)}</span>
                </div>
                <h3>${escapeHtml(item.title)}</h3>
                <p class="priority-subject">${escapeHtml(item.subject)} &middot; ${escapeHtml(item.topic || 'Coursework')}</p>
                <p class="priority-deadline">Deadline: <strong>${escapeHtml(formatShortDate(item.dueDate))}</strong></p>
                <a href="assignment.html" class="priority-card-link">Go to Submission &rarr;</a>
            `;
            grid.appendChild(card);
        });
    }

    const deadlineSearch = document.getElementById('deadlineSearch');
    const deadlineSubjectFilter = document.getElementById('deadlineSubjectFilter');
    const deadlinePriorityFilter = document.getElementById('deadlinePriorityFilter');

    function syncDeadlineSubjectOptions() {
        if (!deadlineSubjectFilter) return;
        const previous = deadlineSubjectFilter.value || 'all';
        const subjects = [...new Set(assignments.map((a) => a.subject).filter(Boolean))];
        deadlineSubjectFilter.innerHTML = '<option value="all">All Subjects</option>';
        subjects.forEach((subj) => {
            const opt = document.createElement('option');
            opt.value = subj;
            opt.textContent = subj;
            deadlineSubjectFilter.appendChild(opt);
        });
        deadlineSubjectFilter.value = subjects.includes(previous) ? previous : 'all';
    }

    function renderDeadlinesTable() {
        const tbody = document.getElementById('deadlinesTableBody');
        const emptyEl = document.getElementById('deadlinesEmptyState');
        if (!tbody) return;

        const query = (deadlineSearch?.value || '').toLowerCase().trim();
        const subj = deadlineSubjectFilter?.value || 'all';
        const prio = deadlinePriorityFilter?.value || 'all';

        const sorted = [...assignments].sort((a, b) => {
            const pendingFirst = (getStatus(a) === 'pending' ? 0 : 1) - (getStatus(b) === 'pending' ? 0 : 1);
            if (pendingFirst !== 0) return pendingFirst;
            return String(a.dueDate || '9999-12-31').localeCompare(String(b.dueDate || '9999-12-31'));
        });

        const filtered = sorted.filter((item) => {
            const st = getStatus(item);
            const matchSubj = subj === 'all' || item.subject === subj;
            const matchPrio = prio === 'all' || (item.priority || 'Medium') === prio;
            const haystack = `${item.title || ''} ${item.subject || ''} ${item.topic || ''} ${st}`.toLowerCase();
            const matchQuery = !query || haystack.includes(query);
            return matchSubj && matchPrio && matchQuery;
        });

        setText(
            'deadlinesCountMeta',
            `Showing ${filtered.length} of ${assignments.length} task${assignments.length === 1 ? '' : 's'}`
        );

        tbody.innerHTML = '';

        if (filtered.length === 0) {
            if (emptyEl) emptyEl.hidden = false;
            return;
        }

        if (emptyEl) emptyEl.hidden = true;

        filtered.forEach((item) => {
            const st = getStatus(item);
            const countdown = getCountdownInfo(item);
            const prioLabel = item.priority || 'Medium';
            const prioPill =
                prioLabel === 'High'
                    ? 'pending-pill'
                    : prioLabel === 'Medium'
                      ? 'submitted-pill'
                      : 'evaluated-pill';
            const statusClass =
                st === 'evaluated'
                    ? 'evaluated'
                    : st === 'submitted'
                      ? 'submitted'
                      : 'pending';
            const statusLabel = st.charAt(0).toUpperCase() + st.slice(1);

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>
                    <strong>${escapeHtml(item.title)}</strong>
                </td>
                <td class="subject-cell">${escapeHtml(item.subject)}</td>
                <td class="date-cell">${escapeHtml(formatShortDate(item.dueDate))}</td>
                <td><span class="status-badge ${countdown.cls}">${escapeHtml(countdown.label)}</span></td>
                <td><span class="status-pill ${prioPill}">${escapeHtml(prioLabel)}</span></td>
                <td><span class="status ${statusClass}">${escapeHtml(statusLabel)}</span></td>
            `;
            tbody.appendChild(tr);
        });
    }

    function renderDependencies() {
        const grid = document.getElementById('dependenciesGrid');
        if (!grid) return;

        let totalSteps = 0;
        let doneSteps = 0;
        dependencies.forEach((chain) => {
            (chain.steps || []).forEach((s) => {
                totalSteps++;
                if (s.done) doneSteps++;
            });
        });

        setText('dependenciesMeta', `${doneSteps} of ${totalSteps} milestone steps completed`);
        grid.innerHTML = '';

        dependencies.forEach((chain) => {
            const steps = Array.isArray(chain.steps) ? chain.steps : [];
            const completedCount = steps.filter((s) => s.done).length;
            const pct = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;

            const stepsHtml = steps
                .map((step, idx) => {
                    const prereq = step.dependsOn
                        ? steps.find((s) => s.id === step.dependsOn)
                        : null;
                    const isLocked = Boolean(prereq && !prereq.done);

                    const stateClass = step.done
                        ? 'is-done'
                        : isLocked
                          ? 'is-locked'
                          : 'is-ready';

                    const badgeText = step.done
                        ? 'Completed'
                        : isLocked
                          ? `Depends on Step ${steps.indexOf(prereq) + 1}`
                          : 'Ready to Start';

                    const btnText = step.done ? 'Undo' : isLocked ? 'Locked' : 'Mark Done';

                    return `
                        <li class="dep-step ${stateClass}">
                            <div class="dep-step-info">
                                <span class="dep-step-index">${idx + 1}</span>
                                <div>
                                    <strong>${escapeHtml(step.label)}</strong>
                                    <small>${escapeHtml(badgeText)}</small>
                                </div>
                            </div>
                            <button type="button" class="dep-step-toggle"
                                data-chain-id="${escapeHtml(chain.id)}"
                                data-step-id="${escapeHtml(step.id)}"
                                ${isLocked ? 'data-locked="true"' : ''}>
                                ${escapeHtml(btnText)}
                            </button>
                        </li>
                    `;
                })
                .join('');

            const card = document.createElement('article');
            card.className = 'dependency-card';
            card.innerHTML = `
                <div class="dependency-card-header">
                    <div>
                        <span class="dep-subject-tag">${escapeHtml(chain.subject)}</span>
                        <h3>${escapeHtml(chain.title)}</h3>
                        <p>${escapeHtml(chain.note)}</p>
                    </div>
                    <strong class="dep-progress-label">${pct}%</strong>
                </div>

                <div class="progress-track">
                    <div class="progress-fill" style="width: ${pct}%;"></div>
                </div>

                <ul class="dep-steps-list">
                    ${stepsHtml}
                </ul>
            `;
            grid.appendChild(card);
        });
    }

    function renderRecommendations(stats) {
        const listEl = document.getElementById('recommendationsList');
        if (!listEl) return;

        const recs = [];

        if (stats.overdue.length > 0) {
            recs.push({
                title: `Clear overdue work first: ${stats.overdue[0].title}`,
                detail: `${stats.overdue[0].subject} passed its due date (${formatDayMonth(stats.overdue[0].dueDate)}). Submit it before starting lower-priority tasks.`
            });
        }

        if (stats.overlaps.length > 0) {
            const firstOverlap = stats.overlaps[0];
            recs.push({
                title: `Break the ${formatDayMonth(firstOverlap.first.dueDate)} – ${formatDayMonth(firstOverlap.second.dueDate)} bottleneck`,
                detail: `Finish ${firstOverlap.first.subject} at least one day early so you have a dedicated buffer for ${firstOverlap.second.subject}.`
            });
        }

        if (stats.highPriorityPending.length > 0) {
            const top = stats.highPriorityPending[0];
            recs.push({
                title: `Prioritize "${top.title}" (${top.priority} Priority)`,
                detail: `Block two focused 45-minute sessions today so ${top.subject} doesn't spill into your next deadline.`
            });
        }

        // Check real weak evaluated scores (guarded against null marks)
        const weakEvaluated = assignments.filter(
            (a) => getStatus(a) === 'evaluated' && hasNumericMarks(a) && Number(a.marks) / Number(a.maxMarks) < 0.7
        );
        if (weakEvaluated.length > 0) {
            recs.push({
                title: `Review weak topic: ${weakEvaluated[0].topic || weakEvaluated[0].title}`,
                detail: `You scored ${weakEvaluated[0].marks}/${weakEvaluated[0].maxMarks} in ${weakEvaluated[0].subject}. Schedule a short revision slot in Learning Recovery.`
            });
        }

        // Check real low quiz scores from Learning Recovery (only attempted topics)
        const weakRecovery = loadWeakRecoveryTopics();
        if (weakRecovery.length > 0) {
            recs.push({
                title: `Retest low quiz topic: ${weakRecovery[0].title}`,
                detail: `Your best recorded score in ${weakRecovery[0].subject} is ${weakRecovery[0].pct}%. Follow the 4-step path in Learning Recovery to hit 80%+.`
            });
        }

        // Add dependency milestone tip
        const incompleteDep = dependencies.find((c) => (c.steps || []).some((s) => !s.done));
        if (incompleteDep) {
            const nextStep = incompleteDep.steps.find((s) => !s.done);
            recs.push({
                title: `Unlock the next milestone in ${incompleteDep.title}`,
                detail: `Complete "${nextStep.label}" first to avoid rework on dependent stages.`
            });
        }

        if (recs.length === 0) {
            recs.push({
                title: 'Stay proactive while workload is light',
                detail: 'Use this lighter week to revise earlier notes or get a head start on upcoming coursework.'
            });
        }

        listEl.innerHTML = recs
            .map(
                (r, idx) => `
                <li class="recommendation-item">
                    <span class="rec-index">${idx + 1}</span>
                    <div>
                        <strong>${escapeHtml(r.title)}</strong>
                        <p>${escapeHtml(r.detail)}</p>
                    </div>
                </li>
            `
            )
            .join('');
    }

    function renderAll() {
        const stats = analyzeWorkload();
        renderKPIsAndStatus(stats);
        renderPriorityTasks(stats);
        syncDeadlineSubjectOptions();
        renderDeadlinesTable();
        renderDependencies();
        renderRecommendations(stats);
    }

    // ==========================================
    // 5. DEPENDENCY TOGGLE (WITH CASCADE UNDO)
    // ==========================================
    function cascadeUncheck(steps, rootId) {
        const queue = [rootId];
        while (queue.length > 0) {
            const currentId = queue.shift();
            steps.forEach((s) => {
                if (s.dependsOn === currentId && s.done) {
                    s.done = false;
                    queue.push(s.id);
                }
            });
        }
    }

    function handleDependencyToggle(btn) {
        if (btn.dataset.locked === 'true') {
            showToast('Complete the prerequisite step first to unlock this milestone.', true);
            return;
        }

        const chainId = btn.dataset.chainId;
        const stepId = btn.dataset.stepId;
        const chain = dependencies.find((c) => c.id === chainId);
        const step = chain?.steps?.find((s) => s.id === stepId);
        if (!step) return;

        step.done = !step.done;
        if (!step.done) {
            cascadeUncheck(chain.steps, step.id);
            showToast(`Reopened "${step.label}" and dependent steps.`);
        } else {
            showToast(`Completed "${step.label}"!`);
        }

        saveDependencies(dependencies);
        renderDependencies();
        renderRecommendations(analyzeWorkload());
    }

    // ==========================================
    // 6. EVENTS & LIVE SYNC
    // ==========================================
    deadlineSearch?.addEventListener('input', renderDeadlinesTable);
    document.getElementById('deadlineSearchBtn')?.addEventListener('click', renderDeadlinesTable);
    deadlineSubjectFilter?.addEventListener('change', renderDeadlinesTable);
    deadlinePriorityFilter?.addEventListener('change', renderDeadlinesTable);

    document.addEventListener('click', (e) => {
        const target = e.target;

        // Drawer Toggle
        if (target.closest('#menuToggleBtn')) {
            e.stopPropagation();
            const willOpen = !navDrawer?.classList.contains('open');
            setDrawerOpen(willOpen);
            if (willOpen) setProfileOpen(false);
            return;
        }

        if (target.closest('#closeNavBtn, #drawerOverlay')) {
            setDrawerOpen(false);
            return;
        }

        // Profile Dropdown Toggle
        if (target.closest('#profileBtn')) {
            e.stopPropagation();
            const willOpen = Boolean(profileDropdown?.hidden);
            setProfileOpen(willOpen);
            if (willOpen) setDrawerOpen(false);
            return;
        }

        // Role-Safe Logout
        if (target.closest('#logoutBtn, #drawerLogoutBtn, .dropdown-logout-btn')) {
            if (window.ClassIOAuth?.logoutUser) {
                window.ClassIOAuth.logoutUser('student');
            } else {
                ['classioUser_student', 'classioUser', 'user'].forEach((k) => {
                    try { localStorage.removeItem(k); } catch (_) {}
                });
                window.location.href = '../pages/login.html';
            }
            return;
        }

        // Dependency Step Toggle
        const depBtn = target.closest('.dep-step-toggle');
        if (depBtn) {
            handleDependencyToggle(depBtn);
            return;
        }

        // Close profile dropdown on outside click
        if (profileDropdown && !profileDropdown.hidden && !profileDropdown.contains(target)) {
            setProfileOpen(false);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            setDrawerOpen(false);
            setProfileOpen(false);
        }
    });

    window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_ASSIGNMENTS || e.key === STORAGE_DEPENDENCIES || e.key === STORAGE_RECOVERY) {
            assignments = loadAssignments();
            dependencies = loadDependencies();
            renderAll();
        }
    });

    if (syncChannel) {
        syncChannel.onmessage = (e) => {
            const topic = e?.data?.topic;
            if (topic === 'assignment' || topic === 'assignments' || topic === 'recovery' || topic === 'workload') {
                assignments = loadAssignments();
                dependencies = loadDependencies();
                renderAll();
            }
        };
    }

    loadProfileDisplay();
    renderAll();
});