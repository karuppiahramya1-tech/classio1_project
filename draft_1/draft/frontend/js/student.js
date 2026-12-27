document.addEventListener("DOMContentLoaded", function () {
    const STORAGE_SHARED_CLASSES = "classio_shared_classrooms_v1";
    const STORAGE_LEGACY_CLASSES = "classio_teacher_classrooms";
    const STORAGE_STUDENT_CLASSES = "classio_student_classrooms";
    const STORAGE_ENROLLMENTS = "classio_shared_enrollments_v1";
    const STORAGE_ASSIGNMENTS = "classio_student_assignments";
    const STORAGE_DEPENDENCIES = "classio_task_dependencies";
    const STORAGE_STUDENT_ATTENDANCE = "classio_student_attendance";
    const STORAGE_ATTENDANCE_SESSIONS = "classio_attendance_sessions";
    const STORAGE_RECOVERY = "classio_shared_recovery_v1";

    const PRIORITY_RANK = { High: 1, Medium: 2, Low: 3 };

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

    function isSafeHttpUrl(url) {
        if (!url || typeof url !== "string") return false;
        return /^https?:\/\//i.test(url.trim());
    }

    function formatRole(role) {
        if (!role) return "Student";
        return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
    }

    function getStatus(item) {
        return String(item?.status || "pending").toLowerCase();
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

    function formatCountdownLabel(dueDate) {
        const days = getDaysUntil(dueDate);
        if (days === null) return "No due date";
        if (days < 0) {
            const abs = Math.abs(days);
            return `${abs} day${abs === 1 ? "" : "s"} overdue`;
        }
        if (days === 0) return "Due today";
        if (days === 1) return "Due tomorrow";
        return `In ${days} days`;
    }

    // ==========================================
    // 1. ROLE-SAFE STUDENT PROFILE
    // ==========================================
    function getCurrentStudent() {
        if (window.ClassIOAuth?.getActiveUser) {
            return window.ClassIOAuth.getActiveUser("student");
        }
        const candidate =
            readJson("classioUser_student", null) ||
            readJson("classioUser", null) ||
            readJson("user", null);
        const roleLower = String(candidate?.role || "").toLowerCase();
        if (candidate && (!roleLower || roleLower.includes("student"))) {
            return candidate;
        }
        return null;
    }

    let currentUser = getCurrentStudent();

    function renderProfile() {
        currentUser = getCurrentStudent();
        if (currentUser && currentUser.name) {
            const fullName = String(currentUser.name).trim();
            const initial = fullName.charAt(0).toUpperCase() || "S";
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

        if (target.closest("#joinCodeBtn")) {
            window.location.href = "../student/classrooms.html";
            return;
        }

        if (target.closest("#joinMeetBtn")) {
            const joined = loadJoinedClassrooms();
            const activeMeet = joined.find((c) => isSafeHttpUrl(c.meetLink))?.meetLink || "";
            window.open(activeMeet || "https://meet.google.com/", "_blank", "noopener,noreferrer");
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
    function loadAllClassCatalog() {
        const hasSharedKey = localStorage.getItem(STORAGE_SHARED_CLASSES) !== null;
        const rawList = hasSharedKey
            ? readJson(STORAGE_SHARED_CLASSES, [])
            : readJson(STORAGE_LEGACY_CLASSES, []);
        return Array.isArray(rawList) ? rawList : [];
    }

    function loadJoinedClassrooms() {
        const catalog = loadAllClassCatalog();
        const catalogByCode = new Map();
        catalog.forEach((cls) => {
            const codeKey = String(cls?.code || "").trim().toUpperCase();
            if (codeKey) catalogByCode.set(codeKey, cls);
        });

        const hasEnrollmentsKey = localStorage.getItem(STORAGE_ENROLLMENTS) !== null;
        if (hasEnrollmentsKey) {
            const enrollments = readJson(STORAGE_ENROLLMENTS, []);
            if (Array.isArray(enrollments)) {
                const studentEmail = String(currentUser?.email || "").trim().toLowerCase();
                const hasEmailField = enrollments.some((e) => e && e.studentEmail);
                const scoped = studentEmail && hasEmailField
                    ? enrollments.filter((e) => String(e?.studentEmail || "").trim().toLowerCase() === studentEmail)
                    : enrollments;

                const seenCodes = new Set();
                const joined = [];
                scoped.forEach((enr) => {
                    const codeKey = String(enr?.classCode || enr?.code || "").trim().toUpperCase();
                    if (!codeKey || seenCodes.has(codeKey)) return;
                    seenCodes.add(codeKey);

                    const match = catalogByCode.get(codeKey);
                    joined.push({
                        title: String(match?.title || match?.name || enr?.classTitle || enr?.title || codeKey).trim(),
                        subject: String(match?.subject || enr?.subject || "Course").trim(),
                        code: String(match?.code || enr?.classCode || codeKey).trim(),
                        meetLink: String(match?.meetLink || enr?.meetLink || "").trim()
                    });
                });
                return joined;
            }
        }

        const studentClasses = readJson(STORAGE_STUDENT_CLASSES, null);
        if (Array.isArray(studentClasses)) {
            return studentClasses
                .filter((cls) => cls && (cls.title || cls.name))
                .map((cls) => ({
                    title: String(cls.title || cls.name).trim(),
                    subject: String(cls.subject || "Course").trim(),
                    code: String(cls.code || "JOINED").trim(),
                    meetLink: String(cls.meetLink || "").trim()
                }));
        }

        return [];
    }

    function loadAssignmentsStats() {
        const saved = readJson(STORAGE_ASSIGNMENTS, []);
        const list = Array.isArray(saved) ? saved : [];

        const pendingList = list
            .filter((a) => getStatus(a) === "pending")
            .sort((a, b) => {
                const dateCmp = String(a.dueDate || "9999-12-31").localeCompare(String(b.dueDate || "9999-12-31"));
                if (dateCmp !== 0) return dateCmp;
                return (PRIORITY_RANK[a.priority] || 3) - (PRIORITY_RANK[b.priority] || 3);
            });

        const submittedCount = list.filter((a) => {
            const st = getStatus(a);
            return st === "submitted" || st === "evaluated";
        }).length;
        const pendingCount = pendingList.length;
        const total = list.length;
        const submitPercent = total > 0 ? Math.round((submittedCount / total) * 100) : null;

        // Workload pressure & 3-day overlap detection (matches js/workload.js)
        const overdue = pendingList.filter((a) => {
            const days = getDaysUntil(a.dueDate);
            return days !== null && days < 0;
        });
        const dueNext7 = pendingList.filter((a) => {
            const days = getDaysUntil(a.dueDate);
            return days !== null && days >= 0 && days <= 7;
        });
        const highPriorityPending = pendingList.filter((a) => a.priority === "High");

        const dated = [...pendingList]
            .filter((a) => parseIsoDate(a.dueDate))
            .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
        let overlapCount = 0;
        for (let i = 0; i < dated.length - 1; i++) {
            const d1 = parseIsoDate(dated[i].dueDate);
            const d2 = parseIsoDate(dated[i + 1].dueDate);
            const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
            if (diffDays >= 0 && diffDays <= 3) overlapCount += 1;
        }

        const rawScore =
            pendingCount * 14 +
            dueNext7.length * 15 +
            highPriorityPending.length * 10 +
            overlapCount * 18 +
            overdue.length * 22;
        const pressureScore = pendingCount === 0 ? 0 : Math.min(100, rawScore);

        let workloadLevel = "No Tasks";
        if (total > 0) {
            if (overdue.length > 0 || overlapCount >= 1 || dueNext7.length >= 3 || pressureScore >= 70) {
                workloadLevel = "High";
            } else if (dueNext7.length >= 2 || pendingCount >= 3 || pressureScore >= 38) {
                workloadLevel = "Moderate";
            } else {
                workloadLevel = "Balanced";
            }
        }

        return {
            total,
            submittedCount,
            pendingCount,
            submitPercent,
            pendingList,
            workloadLevel,
            pressureScore
        };
    }

    function loadAttendanceStats() {
        const studentEmail = String(currentUser?.email || "").trim().toLowerCase();
        const rawRecords = [];

        function collect(entry) {
            if (Array.isArray(entry)) {
                entry.forEach(collect);
                return;
            }
            if (!entry || typeof entry !== "object") return;
            if (Array.isArray(entry.records)) {
                entry.records.forEach(collect);
                return;
            }
            if (entry.status !== undefined && entry.status !== null && String(entry.status).trim() !== "") {
                rawRecords.push(entry);
            }
        }

        const studentAtt = readJson(STORAGE_STUDENT_ATTENDANCE, null);
        const sessionAtt = readJson(STORAGE_ATTENDANCE_SESSIONS, null);

        if (studentAtt !== null) {
            collect(studentAtt);
        } else if (sessionAtt && typeof sessionAtt === "object") {
            Object.values(sessionAtt).forEach(collect);
        }

        if (rawRecords.length === 0) {
            return { totalRecords: 0, presentPercent: null, absentPercent: null };
        }

        const hasEmailField = rawRecords.some((r) => r.studentEmail);
        const relevant = studentEmail && hasEmailField
            ? rawRecords.filter((r) => String(r.studentEmail || "").trim().toLowerCase() === studentEmail)
            : rawRecords;

        if (relevant.length === 0) {
            return { totalRecords: 0, presentPercent: null, absentPercent: null };
        }

        const presentCount = relevant.filter(
            (r) => String(r.status || "").trim().toLowerCase() === "present"
        ).length;
        const presentPercent = Math.round((presentCount / relevant.length) * 100);

        return {
            totalRecords: relevant.length,
            presentPercent,
            absentPercent: Math.max(0, 100 - presentPercent)
        };
    }

    function loadNextDependencyItem() {
        const chains = readJson(STORAGE_DEPENDENCIES, []);
        if (!Array.isArray(chains)) return null;

        for (const chain of chains) {
            const steps = Array.isArray(chain?.steps) ? chain.steps : [];
            const nextStep = steps.find((s) => {
                if (!s || s.done) return false;
                if (!s.dependsOn) return true;
                const prereq = steps.find((p) => p.id === s.dependsOn);
                return !prereq || prereq.done;
            });
            if (nextStep) {
                return {
                    dot: "purple-dot",
                    title: nextStep.label,
                    detail: `${chain.title || "Project"} · Next unlocked milestone`,
                    due: "Ready"
                };
            }
        }
        return null;
    }

    function loadWeakRecoveryItem() {
        const saved = readJson(STORAGE_RECOVERY, null);
        if (!saved || typeof saved !== "object") return null;

        let weakest = null;
        if (Array.isArray(saved.topics)) {
            saved.topics.forEach((t) => {
                if (!t || Number(t.attempts) <= 0 || t.score === null || t.score === undefined) return;
                const pct = Number(t.score);
                if (Number.isFinite(pct) && pct < 80 && (!weakest || pct < weakest.pct)) {
                    weakest = { title: t.title || t.name || "Topic", subject: t.subject || "Course", pct: Math.round(pct) };
                }
            });
        } else if (saved.resultsByTopic && typeof saved.resultsByTopic === "object") {
            Object.values(saved.resultsByTopic).forEach((stat) => {
                if (!stat || Number(stat.attempts) <= 0 || stat.bestPct === null || stat.bestPct === undefined) return;
                const pct = Number(stat.bestPct);
                if (Number.isFinite(pct) && pct < 80 && (!weakest || pct < weakest.pct)) {
                    weakest = { title: stat.topicName || "Topic", subject: stat.subject || "Course", pct: Math.round(pct) };
                }
            });
        }

        if (!weakest) return null;
        return {
            dot: "teal-dot",
            title: `Revise: ${weakest.title}`,
            detail: `${weakest.subject} · Best quiz score: ${weakest.pct}%`,
            due: "Recovery"
        };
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
        const classrooms = loadJoinedClassrooms();
        const asg = loadAssignmentsStats();
        const attendance = loadAttendanceStats();

        // Top 4 KPI Cards
        setText("totalClassrooms", String(classrooms.length));
        setText("pendingAssignments", String(asg.pendingCount));
        setText("workloadStatus", asg.workloadLevel);
        setText("averageAttendance", attendance.presentPercent === null ? "—" : `${attendance.presentPercent}%`);

        // Assignment Progress Card
        setText("assignmentProgress", asg.submitPercent === null ? "—" : `${asg.submitPercent}%`);
        setText("submittedAssignments", `${asg.submittedCount} / ${asg.total}`);
        setText("submittedCount", String(asg.submittedCount));
        setText("pendingCount", String(asg.pendingCount));
        const progressCircle = document.getElementById("assignmentProgressCircle");
        if (progressCircle) {
            progressCircle.style.setProperty("--progress", `${asg.submitPercent ?? 0}%`);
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

        // Joined Classrooms List
        const iconThemes = ["subject-blue", "subject-purple", "subject-teal"];
        const classroomListEl = document.getElementById("dashboardClassroomList");
        if (classroomListEl) {
            classroomListEl.innerHTML = "";
            if (classrooms.length === 0) {
                classroomListEl.innerHTML = `<p class="loading-message">No classrooms joined yet. Click + to join with a class code.</p>`;
            } else {
                classrooms.forEach((cls, idx) => {
                    const item = document.createElement("div");
                    item.className = "classroom-item";
                    const letter = cls.title.charAt(0).toUpperCase() || "C";
                    const themeClass = iconThemes[idx % iconThemes.length];

                    const actionHtml = isSafeHttpUrl(cls.meetLink)
                        ? `<a href="${escapeHtml(cls.meetLink)}" target="_blank" rel="noopener noreferrer" class="class-status">Join GMeet</a>`
                        : `<span class="class-status">${escapeHtml(cls.code || "JOINED")}</span>`;

                    item.innerHTML = `
                        <div class="subject-icon ${themeClass}">${escapeHtml(letter)}</div>
                        <div class="classroom-info">
                            <h4>${escapeHtml(cls.title)}</h4>
                            <p>${escapeHtml(cls.subject)} · ${escapeHtml(cls.code)}</p>
                        </div>
                        ${actionHtml}
                    `;
                    classroomListEl.appendChild(item);
                });
            }
        }

        // Workload & Dependencies List (100% Real-Time)
        const workloadListEl = document.getElementById("workloadPriorityList");
        if (workloadListEl) {
            const dots = ["", "purple-dot", "teal-dot"];
            const items = asg.pendingList.slice(0, 2).map((task, idx) => ({
                dot: dots[idx % dots.length],
                title: task.title || "Assignment",
                detail: `${task.subject || "Course"} · ${task.priority || "Medium"} Priority`,
                due: formatCountdownLabel(task.dueDate)
            }));

            const nextDep = loadNextDependencyItem();
            if (nextDep && items.length < 3) items.push(nextDep);

            const weakQuiz = loadWeakRecoveryItem();
            if (weakQuiz && items.length < 3) items.push(weakQuiz);

            if (items.length === 0 && asg.pendingList.length > 2) {
                items.push({
                    dot: "teal-dot",
                    title: asg.pendingList[2].title || "Assignment",
                    detail: `${asg.pendingList[2].subject || "Course"} · ${asg.pendingList[2].priority || "Medium"} Priority`,
                    due: formatCountdownLabel(asg.pendingList[2].dueDate)
                });
            }

            if (items.length === 0) {
                items.push({
                    dot: "",
                    title: "All Caught Up",
                    detail: "No pending assignments, unlocked milestones, or weak quiz topics right now.",
                    due: "Clear"
                });
            }

            workloadListEl.innerHTML = "";
            items.slice(0, 3).forEach((rowItem) => {
                const row = document.createElement("div");
                row.className = "activity-item";
                row.innerHTML = `
                    <span class="activity-dot ${rowItem.dot}"></span>
                    <div>
                        <h4>${escapeHtml(rowItem.title)}</h4>
                        <p>${escapeHtml(rowItem.detail)}</p>
                        <small>${escapeHtml(rowItem.due)}</small>
                    </div>
                `;
                workloadListEl.appendChild(row);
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
        STORAGE_STUDENT_CLASSES,
        STORAGE_ENROLLMENTS,
        STORAGE_ASSIGNMENTS,
        STORAGE_DEPENDENCIES,
        STORAGE_STUDENT_ATTENDANCE,
        STORAGE_ATTENDANCE_SESSIONS,
        STORAGE_RECOVERY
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