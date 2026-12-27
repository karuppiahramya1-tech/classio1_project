document.addEventListener("DOMContentLoaded", function () {
    const STORAGE_SHARED_CLASSES = "classio_shared_classrooms_v1";
    const STORAGE_LEGACY_CLASSES = "classio_teacher_classrooms";
    const STORAGE_ENROLLMENTS = "classio_shared_enrollments_v1";
    const STORAGE_SUBMISSIONS = "classio_submissions";
    const STORAGE_ATTENDANCE = "classio_attendance_sessions";
    const STORAGE_KNOWLEDGE_GAPS = "classio_knowledge_gaps";
    const STORAGE_RECOVERY = "classio_shared_recovery_v1";
    const STORAGE_LAST_STUDENT = "classio_demo_active_student_v1";

    const syncChannel = (() => {
        try {
            return typeof BroadcastChannel !== "undefined"
                ? new BroadcastChannel("classio_demo_sync")
                : null;
        } catch (_) {
            return null;
        }
    })();

    // ==========================================
    // HELPERS
    // ==========================================
    function escapeHtml(text) {
        return String(text ?? "").replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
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

    function formatRole(role) {
        if (!role) return "Teacher";
        return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
    }

    function formatShortTime(iso) {
        if (!iso) return "Live";
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return "Live";
        return d.toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
    }

    // ==========================================
    // 1. ROLE-SAFE TEACHER PROFILE
    // ==========================================
    function renderProfile() {
        let currentUser = null;
        if (window.ClassIOAuth?.getActiveUser) {
            currentUser = window.ClassIOAuth.getActiveUser("teacher");
        } else {
            const candidate =
                readJson("classioUser_teacher", null) ||
                readJson("classioUser", null) ||
                readJson("user", null);
            const roleLower = String(candidate?.role || "").toLowerCase();
            if (candidate && (!roleLower || roleLower === "teacher")) {
                currentUser = candidate;
            }
        }

        if (currentUser && currentUser.name) {
            const fullName = String(currentUser.name).trim();
            const initial = fullName.charAt(0).toUpperCase() || "T";
            const emailId = String(currentUser.email || "").trim();
            const displayRole = formatRole(currentUser.role);

            setText("welcomeHeading", `Welcome, ${fullName}!`);
            setText("profileInitial", initial);
            setText("profileAvatarLarge", initial);
            setText("profileName", fullName);
            setText("profileRole", `Role: ${displayRole}`);
            setText("profileEmail", emailId);

            setText("drawerProfileInitial", initial);
            setText("drawerProfileName", fullName);
            setText("drawerProfileRole", emailId || displayRole);
        }
    }

    // ==========================================
    // 2. SANDWICH DRAWER & TOPBAR DROPDOWNS
    // ==========================================
    const sandwichBtn = document.getElementById("sandwichBtn");
    const sandwichDrawer = document.getElementById("sandwichDrawer");
    const drawerBackdrop = document.getElementById("drawerBackdrop");
    const addClassBtn = document.getElementById("addClassBtn");
    const classActionDropdown = document.getElementById("classActionDropdown");
    const profileBtn = document.getElementById("profileBtn");
    const profileDropdown = document.getElementById("profileDropdown");

    function isDrawerCurrentlyOpen() {
        if (!sandwichDrawer) return false;
        return (
            sandwichDrawer.classList.contains("open") ||
            sandwichDrawer.classList.contains("is-open") ||
            sandwichDrawer.classList.contains("active") ||
            sandwichDrawer.getAttribute("aria-hidden") === "false"
        );
    }

    function setDrawerOpen(isOpen) {
        if (!sandwichDrawer || !drawerBackdrop) return;
        sandwichDrawer.classList.toggle("open", isOpen);
        sandwichDrawer.classList.toggle("is-open", isOpen);
        sandwichDrawer.classList.toggle("active", isOpen);
        sandwichDrawer.setAttribute("aria-hidden", String(!isOpen));

        drawerBackdrop.hidden = !isOpen;
        drawerBackdrop.classList.toggle("open", isOpen);
        drawerBackdrop.classList.toggle("is-open", isOpen);

        sandwichBtn?.setAttribute("aria-expanded", String(isOpen));
        document.body.style.overflow = isOpen ? "hidden" : "";
    }

    function setClassDropdownOpen(isOpen) {
        if (!classActionDropdown) return;
        classActionDropdown.hidden = !isOpen;
        classActionDropdown.classList.toggle("open", isOpen);
        classActionDropdown.classList.toggle("is-open", isOpen);
        addClassBtn?.setAttribute("aria-expanded", String(isOpen));
    }

    function setProfileDropdownOpen(isOpen) {
        if (!profileDropdown) return;
        profileDropdown.hidden = !isOpen;
        profileDropdown.classList.toggle("open", isOpen);
        profileDropdown.classList.toggle("is-open", isOpen);
        profileBtn?.setAttribute("aria-expanded", String(isOpen));
    }

    document.addEventListener("click", function (event) {
        const target = event.target;

        if (target.closest("#sandwichBtn")) {
            event.stopPropagation();
            const willOpen = !isDrawerCurrentlyOpen();
            setDrawerOpen(willOpen);
            if (willOpen) {
                setClassDropdownOpen(false);
                setProfileDropdownOpen(false);
            }
            return;
        }

        if (target.closest("#drawerCloseBtn, #drawerBackdrop")) {
            setDrawerOpen(false);
            return;
        }

        if (target.closest("#addClassBtn")) {
            event.stopPropagation();
            const willOpen = Boolean(classActionDropdown?.hidden);
            setClassDropdownOpen(willOpen);
            if (willOpen) {
                setDrawerOpen(false);
                setProfileDropdownOpen(false);
            }
            return;
        }

        if (target.closest("#createClassBtn")) {
            window.location.href = "../teacher/classrooms.html";
            return;
        }

        if (target.closest("#joinClassBtn")) {
            window.open("https://meet.google.com/new", "_blank", "noopener,noreferrer");
            setClassDropdownOpen(false);
            return;
        }

        if (target.closest("#profileBtn")) {
            event.stopPropagation();
            const willOpen = Boolean(profileDropdown?.hidden);
            setProfileDropdownOpen(willOpen);
            if (willOpen) {
                setDrawerOpen(false);
                setClassDropdownOpen(false);
            }
            return;
        }

        if (classActionDropdown && !classActionDropdown.hidden && !classActionDropdown.contains(target)) {
            setClassDropdownOpen(false);
        }
        if (profileDropdown && !profileDropdown.hidden && !profileDropdown.contains(target)) {
            setProfileDropdownOpen(false);
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
            setDrawerOpen(false);
            setClassDropdownOpen(false);
            setProfileDropdownOpen(false);
        }
    });

    // ==========================================
    // 3. REAL-TIME DATA LOADERS (ZERO HARDCODE)
    // ==========================================
    function loadClassrooms() {
        const hasSharedKey = localStorage.getItem(STORAGE_SHARED_CLASSES) !== null;
        const rawList = hasSharedKey
            ? readJson(STORAGE_SHARED_CLASSES, [])
            : readJson(STORAGE_LEGACY_CLASSES, []);
        const enrollments = readJson(STORAGE_ENROLLMENTS, []);

        if (!Array.isArray(rawList)) return [];

        return rawList
            .filter((cls) => cls && (cls.title || cls.name))
            .map((cls) => {
                const title = String(cls.title || cls.name).trim();
                const code = String(cls.code || "").trim();
                const codeUpper = code.toUpperCase();
                const enrolledCount = Array.isArray(enrollments) && codeUpper
                    ? enrollments.filter((e) => String(e?.classCode || "").toUpperCase() === codeUpper).length
                    : 0;
                const savedCount = Number(cls.studentCount ?? cls.students ?? 0);
                return {
                    title,
                    subject: String(cls.subject || "Course").trim(),
                    code: code || "ACTIVE",
                    students: Math.max(Number.isFinite(savedCount) ? savedCount : 0, enrolledCount)
                };
            });
    }

    function loadSubmissionsStats() {
        const savedSubs = readJson(STORAGE_SUBMISSIONS, []);
        if (!Array.isArray(savedSubs) || savedSubs.length === 0) {
            return { evaluated: 0, pending: 0, total: 0, evalPercent: null };
        }
        const evaluated = savedSubs.filter((s) => String(s?.status || "").toLowerCase() === "evaluated").length;
        const pending = savedSubs.length - evaluated;
        const total = savedSubs.length;
        return {
            evaluated,
            pending,
            total,
            evalPercent: total > 0 ? Math.round((evaluated / total) * 100) : null
        };
    }

    function loadAttendanceStats() {
        const saved = readJson(STORAGE_ATTENDANCE, null);
        let totalRecords = 0;
        let presentRecords = 0;

        function tallyRecords(list) {
            if (!Array.isArray(list)) return;
            list.forEach((item) => {
                if (!item || typeof item !== "object") return;
                if (Array.isArray(item.records)) {
                    tallyRecords(item.records);
                    return;
                }
                if (item.status !== undefined && item.status !== null && String(item.status).trim() !== "") {
                    totalRecords += 1;
                    if (String(item.status).trim().toLowerCase() === "present") {
                        presentRecords += 1;
                    }
                }
            });
        }

        if (Array.isArray(saved)) {
            tallyRecords(saved);
        } else if (saved && typeof saved === "object") {
            Object.values(saved).forEach((entry) => {
                if (Array.isArray(entry)) {
                    tallyRecords(entry);
                } else if (entry && typeof entry === "object" && Array.isArray(entry.records)) {
                    tallyRecords(entry.records);
                }
            });
        }

        if (totalRecords === 0) {
            return { totalRecords: 0, presentRecords: 0, presentPercent: null, absentPercent: null };
        }

        const presentPercent = Math.round((presentRecords / totalRecords) * 100);
        return {
            totalRecords,
            presentRecords,
            presentPercent,
            absentPercent: Math.max(0, 100 - presentPercent)
        };
    }

    function loadRealGapAndQuizActivity() {
        const recovery = readJson(STORAGE_RECOVERY, null);
        const gapRaw = readJson(STORAGE_KNOWLEDGE_GAPS, null);
        const lastStudent = readJson(STORAGE_LAST_STUDENT, null);
        const studentName = recovery?.studentName || lastStudent?.name || "Student";
        const items = [];

        if (recovery && Array.isArray(recovery.history) && recovery.history.length > 0) {
            const latest = recovery.history[0];
            items.push({
                dot: "",
                title: `Quiz Submitted: ${latest.topicName || "Topic"}`,
                detail: `${studentName} scored ${latest.pct}% (${latest.correct}/${latest.total}) in ${latest.subject || "Course"}`,
                time: formatShortTime(latest.submittedAt)
            });
        }

        // Check weak attempted topic (<75%) from Learning Recovery / Knowledge Gap
        let weakest = null;
        if (recovery?.resultsByTopic && typeof recovery.resultsByTopic === "object") {
            Object.values(recovery.resultsByTopic).forEach((stat) => {
                if (!stat || Number(stat.attempts) <= 0 || stat.bestPct === null || stat.bestPct === undefined) return;
                const pct = Number(stat.bestPct);
                if (Number.isFinite(pct) && pct < 75 && (!weakest || pct < weakest.pct)) {
                    weakest = {
                        topicName: stat.topicName || "Topic",
                        subject: stat.subject || "Course",
                        pct: Math.round(pct)
                    };
                }
            });
        } else if (Array.isArray(recovery?.topics)) {
            recovery.topics.forEach((t) => {
                if (!t || Number(t.attempts) <= 0 || t.score === null || t.score === undefined) return;
                const pct = Number(t.score);
                if (Number.isFinite(pct) && pct < 75 && (!weakest || pct < weakest.pct)) {
                    weakest = {
                        topicName: t.title || t.name || "Topic",
                        subject: t.subject || "Course",
                        pct: Math.round(pct)
                    };
                }
            });
        }

        if (weakest) {
            items.push({
                dot: "purple-dot",
                title: `Needs Attention: ${weakest.topicName}`,
                detail: `Best recorded score is ${weakest.pct}% in ${weakest.subject} — review on Knowledge Gap Map`,
                time: "Live"
            });
        }

        // Count real topics added in Knowledge Gap Map
        const classesMap = gapRaw && gapRaw.classes && typeof gapRaw.classes === "object"
            ? gapRaw.classes
            : (gapRaw && typeof gapRaw === "object" ? gapRaw : null);
        if (classesMap) {
            const topicCount = Object.values(classesMap).reduce(
                (sum, cls) => sum + (Array.isArray(cls?.topics) ? cls.topics.length : 0),
                0
            );
            if (topicCount > 0 && items.length < 2) {
                items.push({
                    dot: "",
                    title: "Knowledge Gap Map Synced",
                    detail: `${topicCount} syllabus topic${topicCount === 1 ? "" : "s"} tracked across classrooms`,
                    time: "Active"
                });
            }
        }

        return items;
    }

    // ==========================================
    // 4. LIVE DASHBOARD SEARCH
    // ==========================================
    const searchInput = document.getElementById("dashboardSearch");
    const clearSearchBtn = document.getElementById("clearSearchBtn");
    const searchStatus = document.getElementById("searchStatus");
    const emptySearchMessage = document.getElementById("emptySearchMessage");
    const searchableCards = Array.from(document.querySelectorAll(".searchable"));

    function filterDashboard() {
        const query = (searchInput?.value || "").toLowerCase().trim();
        if (clearSearchBtn) clearSearchBtn.hidden = query.length === 0;

        let visibleCount = 0;
        searchableCards.forEach((card) => {
            const textContent = `${card.textContent} ${card.dataset.search || ""}`.toLowerCase();
            const isMatch = !query || textContent.includes(query);
            card.hidden = !isMatch;
            card.classList.toggle("is-hidden", !isMatch);
            if (isMatch) visibleCount += 1;
        });

        if (searchStatus) {
            searchStatus.textContent = query
                ? `Showing ${visibleCount} matching card${visibleCount === 1 ? "" : "s"}`
                : "";
        }

        if (emptySearchMessage) {
            emptySearchMessage.hidden = visibleCount > 0;
        }
    }

    searchInput?.addEventListener("input", filterDashboard);
    clearSearchBtn?.addEventListener("click", function () {
        if (searchInput) {
            searchInput.value = "";
            searchInput.focus();
        }
        filterDashboard();
    });

    // ==========================================
    // 5. RENDER DASHBOARD
    // ==========================================
    function renderDashboard() {
        const classrooms = loadClassrooms();
        const subs = loadSubmissionsStats();
        const attendance = loadAttendanceStats();
        const totalStudentsCount = classrooms.reduce((sum, cls) => sum + cls.students, 0);

        // Top 4 KPI Cards
        setText("totalClassrooms", String(classrooms.length));
        setText("pendingEvaluations", String(subs.pending));
        setText("totalStudents", String(totalStudentsCount));
        setText("averageAttendance", attendance.presentPercent === null ? "—" : `${attendance.presentPercent}%`);

        // Assignment Overview Card
        setText("assignmentProgress", subs.evalPercent === null ? "—" : `${subs.evalPercent}%`);
        setText("evaluatedAssignments", `${subs.evaluated} / ${subs.total}`);
        setText("evaluatedCount", String(subs.evaluated));
        setText("pendingCount", String(subs.pending));
        const progressCircle = document.getElementById("assignmentProgressCircle");
        if (progressCircle) {
            progressCircle.style.setProperty("--progress", `${subs.evalPercent ?? 0}%`);
        }

        // Attendance Overview Card
        const attendancePctEl = document.getElementById("attendancePercentage");
        if (attendancePctEl) {
            attendancePctEl.innerHTML = attendance.presentPercent === null
                ? `—<small>Present</small>`
                : `${attendance.presentPercent}%<small>Present</small>`;
        }
        setText("presentPercentage", attendance.presentPercent === null ? "—" : `${attendance.presentPercent}%`);
        setText("absentPercentage", attendance.absentPercent === null ? "—" : `${attendance.absentPercent}%`);
        const attendanceChart = document.getElementById("attendanceChart");
        if (attendanceChart) {
            attendanceChart.style.setProperty("--progress", `${attendance.presentPercent ?? 0}%`);
        }

        // Active Classrooms List
        const iconThemes = ["subject-blue", "subject-purple", "subject-teal"];
        const classroomListEl = document.getElementById("dashboardClassroomList");
        if (classroomListEl) {
            classroomListEl.innerHTML = "";
            if (classrooms.length === 0) {
                classroomListEl.innerHTML = `<p class="loading-message">No classrooms created yet. Click + to create your first classroom.</p>`;
            } else {
                classrooms.forEach((cls, idx) => {
                    const item = document.createElement("div");
                    item.className = "classroom-item";
                    const letter = cls.title.charAt(0).toUpperCase() || "C";
                    const themeClass = iconThemes[idx % iconThemes.length];
                    const studentLabel = cls.students === 1 ? "1 Student" : `${cls.students} Students`;

                    item.innerHTML = `
                        <div class="subject-icon ${themeClass}">${escapeHtml(letter)}</div>
                        <div class="classroom-info">
                            <h4>${escapeHtml(cls.title)}</h4>
                            <p>${escapeHtml(cls.subject)} · ${escapeHtml(studentLabel)}</p>
                        </div>
                        <span class="class-status">${escapeHtml(cls.code)}</span>
                    `;
                    classroomListEl.appendChild(item);
                });
            }
        }

        // Recent Activity Feed (100% Real-Time)
        const activityListEl = document.getElementById("recentActivityList");
        if (activityListEl) {
            const activities = [...loadRealGapAndQuizActivity()];

            if (attendance.totalRecords > 0) {
                activities.push({
                    dot: "purple-dot",
                    title: "Attendance Recorded",
                    detail: `${attendance.presentPercent}% present across ${attendance.totalRecords} logged entr${attendance.totalRecords === 1 ? "y" : "ies"}`,
                    time: "Live"
                });
            }

            if (subs.total > 0) {
                activities.push({
                    dot: "teal-dot",
                    title: "Assignment Submissions",
                    detail: `${subs.pending} pending evaluation · ${subs.evaluated} evaluated`,
                    time: "Queue"
                });
            }

            if (activities.length === 0) {
                activities.push({
                    dot: "",
                    title: "No Activity Recorded Yet",
                    detail: "Create classrooms, mark attendance, or wait for a student quiz submission to see live updates here.",
                    time: "Ready"
                });
            }

            activityListEl.innerHTML = "";
            activities.slice(0, 4).forEach((act) => {
                const row = document.createElement("div");
                row.className = "activity-item";
                row.innerHTML = `
                    <span class="activity-dot ${act.dot}"></span>
                    <div>
                        <h4>${escapeHtml(act.title)}</h4>
                        <p>${escapeHtml(act.detail)}</p>
                        <small>${escapeHtml(act.time)}</small>
                    </div>
                `;
                activityListEl.appendChild(row);
            });
        }

        if (searchInput?.value.trim()) {
            filterDashboard();
        }
    }

    // ==========================================
    // 6. CROSS-TAB LIVE SYNC
    // ==========================================
    const WATCHED_KEYS = new Set([
        STORAGE_SHARED_CLASSES,
        STORAGE_LEGACY_CLASSES,
        STORAGE_ENROLLMENTS,
        STORAGE_SUBMISSIONS,
        STORAGE_ATTENDANCE,
        STORAGE_KNOWLEDGE_GAPS,
        STORAGE_RECOVERY,
        STORAGE_LAST_STUDENT
    ]);

    window.addEventListener("storage", function (e) {
        if (WATCHED_KEYS.has(e.key)) {
            renderDashboard();
        }
    });

    if (syncChannel) {
        syncChannel.onmessage = function () {
            renderDashboard();
        };
    }

    renderProfile();
    renderDashboard();
});