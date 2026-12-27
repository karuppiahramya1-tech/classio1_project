document.addEventListener("DOMContentLoaded", () => {
    const RESULTS_VERSION = 3; // Matches recovery.js reader
    const SCHEMA_VERSION = 4;  // Strips old hardcoded unattempted scores

    const STORAGE_CLASSROOMS = "classio_shared_classrooms_v1";
    const STORAGE_ENROLLMENTS = "classio_shared_enrollments_v1";
    const STORAGE_KNOWLEDGE_GAPS = "classio_knowledge_gaps";
    const STORAGE_RESULTS = "classio_shared_recovery_v1";
    const STORAGE_LAST_STUDENT = "classio_demo_active_student_v1";

    // Matches the 5 built-in topics in recovery.js — zero hardcoded percentages
    const DEFAULT_TOPICS_BY_CLASS = {
        "Database Management": [
            {
                id: "dbms-2",
                recoveryId: "sql-queries",
                name: "SQL Queries",
                score: null,
                struggling: 0,
                action: "Practice SQL Basics and simple Query Problems",
                questions: [],
                retestQuestions: [],
                builtInMcqs: true
            },
            {
                id: "dbms-3",
                recoveryId: "db-normalization",
                name: "Normalization",
                score: null,
                struggling: 0,
                action: "Break sample unnormalized tables into 1NF, 2NF, and 3NF",
                questions: [],
                retestQuestions: [],
                builtInMcqs: true
            }
        ],
        "Web Development": [
            {
                id: "web-3",
                recoveryId: "js-basics",
                name: "JavaScript",
                score: null,
                struggling: 0,
                action: "Practice JavaScript Basics and simple Problem Solving",
                questions: [],
                retestQuestions: [],
                builtInMcqs: true
            },
            {
                id: "web-4",
                recoveryId: "dom-manipulation",
                name: "DOM Manipulation",
                score: null,
                struggling: 0,
                action: "Select elements, handle events, and update text dynamically",
                questions: [],
                retestQuestions: [],
                builtInMcqs: true
            }
        ],
        "Java Programming": [
            {
                id: "java-3",
                recoveryId: "java-arrays",
                name: "Arrays",
                score: null,
                struggling: 0,
                action: "Practice Array Basics and simple Array Problems",
                questions: [],
                retestQuestions: [],
                builtInMcqs: true
            }
        ]
    };

    const BUILT_IN_ID_SET = new Set(
        Object.values(DEFAULT_TOPICS_BY_CLASS).flat().flatMap((t) => [t.id, t.recoveryId])
    );

    const syncChannel = (() => {
        try {
            return typeof BroadcastChannel !== "undefined"
                ? new BroadcastChannel("classio_demo_sync")
                : null;
        } catch {
            return null;
        }
    })();

    // ---------- Helpers ----------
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
            const parsed = JSON.parse(localStorage.getItem(key) || "null");
            return parsed !== null ? parsed : fallback;
        } catch {
            return fallback;
        }
    }

    function clampScoreOrNull(val) {
        if (val === null || val === undefined || val === "") return null;
        const n = Number(val);
        if (!Number.isFinite(n)) return null;
        return Math.min(100, Math.max(0, Math.round(n)));
    }

    function isValidQuestion(q) {
        if (!q || typeof q.prompt !== "string" || !q.prompt.trim()) return false;
        if (!Array.isArray(q.options) || q.options.length < 2) return false;
        if (q.correct === null || q.correct === "" || typeof q.correct === "boolean") return false;
        const c = Number(q.correct);
        return Number.isInteger(c) && c >= 0 && c < q.options.length;
    }

    function cloneDefaultsMap() {
        const classes = {};
        Object.entries(DEFAULT_TOPICS_BY_CLASS).forEach(([className, list]) => {
            classes[className] = {
                totalStudents: 0,
                topics: JSON.parse(JSON.stringify(list))
            };
        });
        return classes;
    }

    function broadcastSync(topic = "knowledge-gap") {
        try {
            syncChannel?.postMessage({ topic, at: Date.now() });
        } catch {
            // BroadcastChannel unavailable
        }
    }

    function showToast(message, isError = false) {
        let toast = document.getElementById("classioToast");
        if (!toast) {
            toast = document.createElement("div");
            toast.id = "classioToast";
            Object.assign(toast.style, {
                position: "fixed",
                bottom: "24px",
                right: "24px",
                zIndex: "2000",
                padding: "13px 18px",
                borderRadius: "12px",
                fontWeight: "700",
                fontSize: "0.92rem",
                boxShadow: "0 14px 30px rgba(0,0,0,0.18)",
                transition: "opacity 0.2s ease"
            });
            document.body.appendChild(toast);
        }

        toast.style.background = isError ? "#be123c" : "#064e3b";
        toast.style.color = "#ffffff";
        toast.textContent = message;
        toast.hidden = false;
        toast.style.opacity = "1";

        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => {
            toast.style.opacity = "0";
            setTimeout(() => { toast.hidden = true; }, 220);
        }, 3200);
    }

    // ---------- 1. Role-Safe User Profile Sync ----------
    const storedUser = readJson("classioUser", null) || readJson("user", null);
    if (storedUser && storedUser.name) {
        const roleLower = String(storedUser.role || "").toLowerCase();
        if (!roleLower || roleLower === "teacher") {
            const name = String(storedUser.name);
            const role = String(storedUser.role || "Teacher");
            const email = String(storedUser.email || "");
            const initial = name.trim().charAt(0).toUpperCase() || "T";

            setText("profileInitial", initial);
            setText("profileAvatarLarge", initial);
            setText("profileName", name);
            setText("profileRole", role);
            setText("profileEmail", email);

            setText("drawerProfileInitial", initial);
            setText("drawerProfileName", name);
            setText("drawerProfileRole", role);
        }
    }

    // ---------- 2. Data Stores (Default Topics + Zero Hardcoded Percentages) ----------
    function loadGapStore() {
        const saved = readJson(STORAGE_KNOWLEDGE_GAPS, null);
        if (
            saved &&
            saved.version === RESULTS_VERSION &&
            saved.schemaVersion === SCHEMA_VERSION &&
            saved.classes &&
            typeof saved.classes === "object"
        ) {
            return saved;
        }

        const classes = cloneDefaultsMap();

        // Migrate any custom classes, topics, and custom MCQs while stripping old hardcoded scores
        const legacyClasses = saved && typeof saved === "object"
            ? (saved.classes && typeof saved.classes === "object" ? saved.classes : saved)
            : null;

        if (legacyClasses) {
            Object.entries(legacyClasses).forEach(([className, classData]) => {
                if (!classData || !Array.isArray(classData.topics)) return;
                if (!classes[className]) {
                    classes[className] = {
                        totalStudents: Math.max(0, Number(classData.totalStudents) || 0),
                        topics: []
                    };
                }

                classData.topics.forEach((raw) => {
                    if (!raw || !raw.name) return;
                    const lowerName = String(raw.name).trim().toLowerCase();
                    if (lowerName === "core fundamentals" && !raw.pendingRecoveryPush) return;

                    const targetList = classes[className].topics;
                    const existing = targetList.find(
                        (t) =>
                            t.id === raw.id ||
                            (raw.recoveryId && t.recoveryId === raw.recoveryId) ||
                            t.name.toLowerCase() === lowerName
                    );

                    const customA = Array.isArray(raw.questions) ? raw.questions.filter(isValidQuestion) : [];
                    const customB = Array.isArray(raw.retestQuestions) ? raw.retestQuestions.filter(isValidQuestion) : [];

                    if (existing) {
                        if (customA.length) existing.questions = customA;
                        if (customB.length) existing.retestQuestions = customB;
                        if (raw.action) existing.action = String(raw.action).trim();
                        existing.score = null; // Clear old hardcoded baseline percentages
                    } else if (
                        !(/^(java|dbms|web)-\d+$/.test(String(raw.id || ""))) ||
                        customA.length > 0 ||
                        customB.length > 0
                    ) {
                        targetList.push({
                            id: String(raw.id || `topic-${Date.now()}`),
                            recoveryId: String(raw.recoveryId || raw.id || `topic-${Date.now()}`),
                            name: String(raw.name).trim(),
                            score: null,
                            struggling: 0,
                            action: String(raw.action || "").trim(),
                            questions: customA,
                            retestQuestions: customB,
                            builtInMcqs: BUILT_IN_ID_SET.has(String(raw.recoveryId || raw.id || ""))
                        });
                    }
                });
            });
        }

        const migratedStore = {
            version: RESULTS_VERSION,
            schemaVersion: SCHEMA_VERSION,
            classes
        };
        saveGapStore(migratedStore, false);
        return migratedStore;
    }

    function saveGapStore(store, shouldBroadcast = true) {
        store.version = RESULTS_VERSION;
        store.schemaVersion = SCHEMA_VERSION;
        try {
            localStorage.setItem(STORAGE_KNOWLEDGE_GAPS, JSON.stringify(store));
        } catch {
            // Storage unavailable or full
        }
        if (shouldBroadcast) broadcastSync("knowledge-gap");
    }

    function loadStudentResults() {
        const saved = readJson(STORAGE_RESULTS, null);
        return saved && typeof saved === "object" ? saved : null;
    }

    function getStudentLabel(resultState) {
        if (resultState?.studentName) return resultState.studentName;
        const last = readJson(STORAGE_LAST_STUDENT, null);
        return last?.name || "Student";
    }

    function resolveStudentStat(topic, resultState) {
        if (!resultState) return null;

        const map = resultState.resultsByTopic;
        if (map && typeof map === "object") {
            const direct = (topic.recoveryId && map[topic.recoveryId]) || map[topic.id];
            if (direct && Number(direct.attempts) > 0) {
                return {
                    attempts: Number(direct.attempts) || 0,
                    bestPct: clampScoreOrNull(direct.bestPct),
                    latestPct: clampScoreOrNull(direct.latestPct),
                    lastCorrect: Number(direct.lastCorrect) || 0,
                    lastTotal: Number(direct.lastTotal) || 0
                };
            }
        }

        if (Array.isArray(resultState.topics)) {
            const lowerName = String(topic.name || "").trim().toLowerCase();
            const match = resultState.topics.find(
                (t) =>
                    t &&
                    (
                        (topic.recoveryId && t.id === topic.recoveryId) ||
                        t.id === topic.id ||
                        String(t.title || t.name || "").trim().toLowerCase() === lowerName
                    )
            );
            if (match && Number(match.attempts) > 0 && match.score !== null && match.score !== undefined) {
                return {
                    attempts: Number(match.attempts) || 0,
                    bestPct: clampScoreOrNull(match.score),
                    latestPct: clampScoreOrNull(match.lastScore ?? match.score),
                    lastCorrect: Number(match.lastCorrect) || 0,
                    lastTotal: Number(match.lastTotal) || 0
                };
            }
        }

        return null;
    }

    function getEffectiveScore(topic, resultState) {
        const stat = resolveStudentStat(topic, resultState);
        if (stat && stat.bestPct !== null) {
            return { score: stat.bestPct, source: "student", stat };
        }
        const manual = clampScoreOrNull(topic.score);
        if (manual !== null) {
            return { score: manual, source: "manual", stat: null };
        }
        return { score: null, source: "none", stat: null };
    }

    // ---------- 3. Drawer, Dropdown, Modal & Dynamic MCQ Builder ----------
    const navDrawer = document.getElementById("navDrawer");
    const drawerOverlay = document.getElementById("drawerOverlay");
    const menuBtn = document.getElementById("menuToggleBtn");
    const plusMenuBtn = document.getElementById("plusMenuBtn");
    const plusDropdown = document.getElementById("plusDropdown");
    const profileBtn = document.getElementById("profileBtn");
    const profileDropdown = document.getElementById("profileDropdown");
    const topicModal = document.getElementById("topicModal");
    const topicForm = document.getElementById("topicForm");
    const classroomSelect = document.getElementById("gapClassroomSelect");
    const topicSearchInput = document.getElementById("topicSearchInput");
    const topicCardsGrid = document.getElementById("topicCardsGrid");
    const topicEmptyState = document.getElementById("topicEmptyState");
    const recommendationsGrid = document.getElementById("recommendationsGrid");

    // Make baseline score & struggling optional so Teacher never has to enter fake percentages
    const scoreInputEl = document.getElementById("topicScoreInput");
    const strugglingInputEl = document.getElementById("topicStrugglingInput");
    if (scoreInputEl) {
        scoreInputEl.required = false;
        scoreInputEl.placeholder = "Optional — auto-filled from quizzes";
    }
    if (strugglingInputEl) {
        strugglingInputEl.required = false;
        strugglingInputEl.placeholder = "0";
    }

    let editingTopicId = null;
    let activeFilter = "all";
    let lastNotifiedStamp = "";

    const modalContent = topicModal?.querySelector(".modal-content");
    if (modalContent) {
        modalContent.style.maxHeight = "90vh";
        modalContent.style.overflowY = "auto";
    }

    // Inject MCQ Builder into existing #topicForm (no HTML edit needed)
    let mcqBuilderWrap = document.getElementById("mcqBuilderWrap");
    let mcqRowsContainer = document.getElementById("mcqRowsContainer");
    if (topicForm && !mcqBuilderWrap) {
        mcqBuilderWrap = document.createElement("div");
        mcqBuilderWrap.id = "mcqBuilderWrap";
        Object.assign(mcqBuilderWrap.style, {
            marginTop: "14px",
            paddingTop: "12px",
            borderTop: "1px solid #e5e7eb"
        });
        mcqBuilderWrap.innerHTML = `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                <div>
                    <strong style="font-size:0.92rem;">Custom Quiz &amp; Retest MCQs (Optional)</strong>
                    <div style="font-size:0.78rem; color:#64748b;">Overrides built-in questions on Student Learning Recovery when added.</div>
                </div>
                <button type="button" id="addMcqRowBtn" class="gap-edit-btn">+ Add Question</button>
            </div>
            <div id="mcqRowsContainer" style="display:flex; flex-direction:column; gap:10px;"></div>
        `;
        const actionsBar = topicForm.querySelector(".modal-actions") || topicForm.querySelector('button[type="submit"]')?.parentElement;
        if (actionsBar) topicForm.insertBefore(mcqBuilderWrap, actionsBar);
        else topicForm.appendChild(mcqBuilderWrap);

        mcqRowsContainer = mcqBuilderWrap.querySelector("#mcqRowsContainer");
    }

    function createMcqRow(data = {}) {
        const setKey = data.set === "B" ? "B" : "A";
        const options = Array.isArray(data.options) ? data.options : ["", "", "", ""];
        const correctIdx = Number.isInteger(Number(data.correct)) ? Number(data.correct) : 0;

        const row = document.createElement("div");
        row.className = "mcq-builder-row";
        Object.assign(row.style, {
            padding: "10px",
            borderRadius: "10px",
            border: "1px solid #cbd5e1",
            background: "#f8fafc",
            display: "flex",
            flexDirection: "column",
            gap: "6px"
        });

        row.innerHTML = `
            <div style="display:flex; gap:8px; align-items:center; justify-content:space-between;">
                <select data-field="set" style="padding:5px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.82rem;">
                    <option value="A" ${setKey === "A" ? "selected" : ""}>Practice (Set A)</option>
                    <option value="B" ${setKey === "B" ? "selected" : ""}>Retest (Set B)</option>
                </select>
                <button type="button" data-action="remove-mcq" style="background:none; border:none; color:#be123c; font-weight:700; cursor:pointer; font-size:0.82rem;">Remove</button>
            </div>
            <input type="text" data-field="prompt" placeholder="Enter question..." value="${escapeHtml(data.prompt || "")}" style="padding:7px 9px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.88rem;">
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                <input type="text" data-field="opt0" placeholder="Option A" value="${escapeHtml(options[0] || "")}" style="padding:6px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.84rem;">
                <input type="text" data-field="opt1" placeholder="Option B" value="${escapeHtml(options[1] || "")}" style="padding:6px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.84rem;">
                <input type="text" data-field="opt2" placeholder="Option C (optional)" value="${escapeHtml(options[2] || "")}" style="padding:6px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.84rem;">
                <input type="text" data-field="opt3" placeholder="Option D (optional)" value="${escapeHtml(options[3] || "")}" style="padding:6px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.84rem;">
            </div>
            <div style="display:grid; grid-template-columns:130px 1fr; gap:6px; align-items:center;">
                <select data-field="correct" style="padding:6px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.84rem;">
                    <option value="0" ${correctIdx === 0 ? "selected" : ""}>Correct: A</option>
                    <option value="1" ${correctIdx === 1 ? "selected" : ""}>Correct: B</option>
                    <option value="2" ${correctIdx === 2 ? "selected" : ""}>Correct: C</option>
                    <option value="3" ${correctIdx === 3 ? "selected" : ""}>Correct: D</option>
                </select>
                <input type="text" data-field="explanation" placeholder="Explanation (optional)" value="${escapeHtml(data.explanation || "")}" style="padding:6px 8px; border-radius:6px; border:1px solid #cbd5e1; font-size:0.84rem;">
            </div>
        `;
        return row;
    }

    function readMcqRows() {
        const setA = [];
        const setB = [];
        const rows = [...(mcqRowsContainer?.querySelectorAll(".mcq-builder-row") || [])];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            const prompt = row.querySelector('[data-field="prompt"]')?.value.trim() || "";
            const rawOpts = [0, 1, 2, 3].map((idx) => row.querySelector(`[data-field="opt${idx}"]`)?.value.trim() || "");
            const rawCorrect = Number(row.querySelector('[data-field="correct"]')?.value || 0);
            const setKey = row.querySelector('[data-field="set"]')?.value === "B" ? "B" : "A";
            const explanation = row.querySelector('[data-field="explanation"]')?.value.trim() || "";

            if (!prompt && rawOpts.every((o) => !o)) continue;
            if (!prompt) return { error: `Question #${i + 1}: enter the question text.` };

            const nonEmpty = [];
            let mappedCorrect = -1;
            rawOpts.forEach((opt, idx) => {
                if (!opt) return;
                if (idx === rawCorrect) mappedCorrect = nonEmpty.length;
                nonEmpty.push(opt);
            });

            if (nonEmpty.length < 2) return { error: `Question #${i + 1}: fill in at least 2 options.` };
            if (mappedCorrect < 0) return { error: `Question #${i + 1}: the selected correct option is blank.` };

            const item = { prompt, options: nonEmpty, correct: mappedCorrect, explanation };
            if (setKey === "B") setB.push(item);
            else setA.push(item);
        }

        return { questions: setA, retestQuestions: setB };
    }

    function setDrawerOpen(isOpen) {
        if (!navDrawer || !drawerOverlay) return;
        navDrawer.classList.toggle("open", isOpen);
        navDrawer.setAttribute("aria-hidden", String(!isOpen));
        drawerOverlay.hidden = !isOpen;
        document.body.classList.toggle("drawer-open", isOpen);
        menuBtn?.setAttribute("aria-expanded", String(isOpen));
    }

    function setPlusDropdownOpen(isOpen) {
        if (!plusDropdown) return;
        plusDropdown.hidden = !isOpen;
        plusMenuBtn?.setAttribute("aria-expanded", String(isOpen));
    }

    function setProfileOpen(isOpen) {
        if (!profileDropdown) return;
        profileDropdown.hidden = !isOpen;
        profileBtn?.setAttribute("aria-expanded", String(isOpen));
    }

    function closeTopicModal() {
        if (topicModal) topicModal.hidden = true;
        editingTopicId = null;
    }

    function openTopicModal(topic = null) {
        if (!classroomSelect?.value || !topicModal) return;

        setDrawerOpen(false);
        setPlusDropdownOpen(false);
        setProfileOpen(false);

        const nameInput = document.getElementById("topicNameInput");
        const actionInput = document.getElementById("topicActionInput");

        if (mcqRowsContainer) mcqRowsContainer.innerHTML = "";

        if (topic) {
            editingTopicId = topic.id;
            setText("topicModalTitle", `Update: ${topic.name}`);
            if (nameInput) nameInput.value = topic.name;
            if (scoreInputEl) scoreInputEl.value = topic.score !== null && topic.score !== undefined ? String(topic.score) : "";
            if (strugglingInputEl) strugglingInputEl.value = topic.struggling ? String(topic.struggling) : "";
            if (actionInput) actionInput.value = topic.action || "";

            (topic.questions || []).forEach((q) => mcqRowsContainer?.appendChild(createMcqRow({ ...q, set: "A" })));
            (topic.retestQuestions || []).forEach((q) => mcqRowsContainer?.appendChild(createMcqRow({ ...q, set: "B" })));
        } else {
            editingTopicId = null;
            setText("topicModalTitle", "Add Topic & Quiz");
            topicForm?.reset();
            if (scoreInputEl) scoreInputEl.value = "";
            if (strugglingInputEl) strugglingInputEl.value = "";
        }

        topicModal.hidden = false;
        nameInput?.focus();
    }

    // ---------- 4. Sync Real Classrooms Alongside Default Subjects ----------
    function syncClassroomOptions() {
        if (!classroomSelect) return;
        const store = loadGapStore();
        const savedClasses = readJson(STORAGE_CLASSROOMS, []);
        const enrollments = readJson(STORAGE_ENROLLMENTS, []);

        let changed = false;
        if (Array.isArray(savedClasses)) {
            savedClasses.forEach((cls) => {
                const title = String(cls?.title || "").trim();
                if (!title) return;
                const clsCode = String(cls.code || "").toUpperCase();
                const enrolledCount = Array.isArray(enrollments) && clsCode
                    ? enrollments.filter((e) => String(e.classCode || "").toUpperCase() === clsCode).length
                    : 0;
                const totalStudents = Math.max(Number(cls.studentCount || cls.students || 0), enrolledCount);

                if (!store.classes[title]) {
                    store.classes[title] = { totalStudents, topics: [] };
                    changed = true;
                } else if (store.classes[title].totalStudents !== totalStudents) {
                    store.classes[title].totalStudents = totalStudents;
                    changed = true;
                }
            });
        }
        if (changed) saveGapStore(store, false);

        const prevVal = classroomSelect.value;
        const classNames = Object.keys(store.classes);
        classroomSelect.innerHTML = "";

        classNames.forEach((name) => {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name;
            classroomSelect.appendChild(opt);
        });

        if (prevVal && store.classes[prevVal]) classroomSelect.value = prevVal;
    }

    // ---------- 5. Render Dashboard ----------
    function getMasteryLevel(score) {
        if (score === null || score === undefined) {
            return { label: "Not Attempted", pillClass: "pending-pill", barClass: "" };
        }
        if (score >= 75) return { label: "Strong", pillClass: "evaluated-pill", barClass: "is-strong" };
        if (score >= 50) return { label: "Moderate", pillClass: "pending-pill", barClass: "is-moderate" };
        return { label: "Low", pillClass: "pending-pill", barClass: "is-critical" };
    }

    function renderDashboard() {
        const selectedClass = classroomSelect?.value || "";
        const store = loadGapStore();
        const resultState = loadStudentResults();
        const studentLabel = getStudentLabel(resultState);

        const classData = selectedClass && store.classes[selectedClass]
            ? store.classes[selectedClass]
            : { totalStudents: 0, topics: [] };
        const topics = Array.isArray(classData.topics) ? classData.topics : [];

        const scoredEntries = topics
            .map((t) => ({ topic: t, info: getEffectiveScore(t, resultState) }))
            .filter((entry) => entry.info.score !== null);

        const attentionEntries = scoredEntries.filter((entry) => entry.info.score < 75);
        const avgMastery = scoredEntries.length > 0
            ? (scoredEntries.reduce((sum, e) => sum + e.info.score, 0) / scoredEntries.length).toFixed(1)
            : null;

        setText("gapTotalStudents", String(classData.totalStudents || 0));
        setText("gapTopicsCovered", String(topics.length));
        setText("gapNeedsAttention", String(attentionEntries.length));
        setText("gapAvgMastery", avgMastery === null ? "—" : `${avgMastery}%`);
        setText(
            "topicSectionSubtitle",
            `${topics.length} topic${topics.length === 1 ? "" : "s"} in ${selectedClass} · ${scoredEntries.length} with quiz results.`
        );

        const query = (topicSearchInput?.value || "").toLowerCase().trim();
        const filteredTopics = topics.filter((t) => {
            const { score } = getEffectiveScore(t, resultState);
            const matchesTab =
                activeFilter === "all" ||
                (activeFilter === "attention" && score !== null && score < 75) ||
                (activeFilter === "strong" && score !== null && score >= 75);
            const matchesQuery = !query || `${t.name} ${t.action || ""}`.toLowerCase().includes(query);
            return matchesTab && matchesQuery;
        });

        if (topicCardsGrid) {
            topicCardsGrid.innerHTML = "";
            filteredTopics.forEach((topic) => {
                const { score, source, stat } = getEffectiveScore(topic, resultState);
                const level = getMasteryLevel(score);
                const setACount = (topic.questions || []).length;
                const setBCount = (topic.retestQuestions || []).length;
                const hasCustomMcqs = setACount > 0 || setBCount > 0;
                const isBuiltIn = Boolean(topic.builtInMcqs || BUILT_IN_ID_SET.has(topic.recoveryId) || BUILT_IN_ID_SET.has(topic.id));

                const quizLabel = hasCustomMcqs
                    ? `Custom MCQs: ${setACount} Set A · ${setBCount} Set B`
                    : (isBuiltIn ? "Uses built-in Student MCQs (3 Set A · 3 Set B)" : "Uses default Student MCQs");

                const barWidth = score === null ? 0 : Math.min(100, Math.max(0, score));
                const scoreText = score === null ? "—" : `${score}%`;
                const pillText = score === null ? level.label : `${score}% · ${level.label}`;
                const scoreSourceLabel = source === "student"
                    ? "Student Best Score"
                    : (source === "manual" ? "Manual Baseline" : "Quiz Percentage");

                const displayStruggling = stat
                    ? (stat.bestPct !== null && stat.bestPct < 75 ? Math.max(1, Number(topic.struggling || 0)) : Math.max(0, Number(topic.struggling || 0) - 1))
                    : Number(topic.struggling || 0);

                const studentStrip = stat
                    ? `<div style="margin:8px 0 6px; padding:8px 10px; border-radius:8px; font-size:0.8rem; font-weight:600; display:flex; justify-content:space-between; flex-wrap:wrap; gap:6px; background:${stat.bestPct >= 75 ? "#ecfdf5" : stat.bestPct >= 50 ? "#fffbeb" : "#fef2f2"}; color:${stat.bestPct >= 75 ? "#065f46" : stat.bestPct >= 50 ? "#92400e" : "#991b1b"}; border:1px solid ${stat.bestPct >= 75 ? "#a7f3d0" : stat.bestPct >= 50 ? "#fde68a" : "#fecaca"};">
                        <span>${escapeHtml(studentLabel)}: Latest ${stat.latestPct}% (${stat.lastCorrect}/${stat.lastTotal})</span>
                        <span>Best: ${stat.bestPct}% · ${stat.attempts} attempt${stat.attempts === 1 ? "" : "s"}</span>
                    </div>`
                    : `<div style="margin:8px 0 6px; padding:7px 10px; border-radius:8px; font-size:0.8rem; background:#f8fafc; color:#64748b; border:1px solid #e2e8f0;">
                        No student quiz attempts yet
                    </div>`;

                const card = document.createElement("article");
                card.className = "gap-topic-card";
                card.innerHTML = `
                    <div class="gap-topic-header">
                        <h3>${escapeHtml(topic.name)}</h3>
                        <span class="status-pill ${level.pillClass}">${escapeHtml(pillText)}</span>
                    </div>

                    <div class="gap-progress-meta">
                        <span>${escapeHtml(scoreSourceLabel)}</span>
                        <strong>${escapeHtml(scoreText)}</strong>
                    </div>

                    <div class="gap-progress-track" role="progressbar" aria-valuenow="${barWidth}" aria-valuemin="0" aria-valuemax="100">
                        <div class="gap-progress-fill ${level.barClass}" style="width:${barWidth}%;"></div>
                    </div>

                    <p class="gap-topic-note">${escapeHtml(quizLabel)}${topic.action ? ` — ${escapeHtml(topic.action)}` : ""}</p>
                    ${studentStrip}

                    <div class="gap-topic-footer" style="flex-wrap:wrap; gap:8px;">
                        <span>${displayStruggling} of ${classData.totalStudents || 0} flagged</span>
                        <div style="display:flex; gap:8px;">
                            <button type="button" class="gap-edit-btn" data-delete-id="${escapeHtml(topic.id)}" style="color:#be123c; border-color:#fecaca;">Delete</button>
                            <button type="button" class="gap-edit-btn" data-topic-id="${escapeHtml(topic.id)}">Edit / Quiz</button>
                        </div>
                    </div>
                `;
                topicCardsGrid.appendChild(card);
            });
        }

        if (topicEmptyState) {
            topicEmptyState.hidden = filteredTopics.length > 0;
            if (topics.length === 0) {
                topicEmptyState.textContent = `No topics added in ${selectedClass} yet. Click Add Topic to create one.`;
            } else if (activeFilter === "attention" && attentionEntries.length === 0) {
                topicEmptyState.textContent = scoredEntries.length === 0
                    ? "No quiz percentages recorded yet — students need to attempt a quiz first."
                    : "All attempted topics in this classroom are at 75% or higher.";
            } else {
                topicEmptyState.textContent = "No topics match your current filter.";
            }
        }

        if (recommendationsGrid) {
            recommendationsGrid.innerHTML = "";
            if (attentionEntries.length === 0) {
                recommendationsGrid.innerHTML = `
                    <p class="classroom-empty-state" style="grid-column:1 / -1;">
                        ${scoredEntries.length === 0
                            ? "No student quiz attempts recorded yet — topics needing attention will appear here once quizzes are submitted."
                            : "All attempted topics in this classroom are currently at 75% or higher."}
                    </p>
                `;
            } else {
                attentionEntries.forEach(({ topic, info }) => {
                    const recCard = document.createElement("article");
                    recCard.className = `gap-rec-card ${info.score < 50 ? "is-critical" : ""}`;
                    recCard.innerHTML = `
                        <div class="gap-topic-header">
                            <h3>${escapeHtml(topic.name)}</h3>
                            <span class="status-pill pending-pill">${info.score}%</span>
                        </div>
                        <p>${escapeHtml(topic.action || "Review fundamentals and assign a Retest (Set B) on Student Learning Recovery.")}</p>
                        <div class="gap-rec-actions">
                            <button type="button" class="gap-edit-btn" data-topic-id="${escapeHtml(topic.id)}">Edit Quiz Questions</button>
                        </div>
                    `;
                    recommendationsGrid.appendChild(recCard);
                });
            }
        }
    }

    // ---------- 6. Form Submit & Cross-Tab Sync ----------
    topicForm?.addEventListener("submit", (e) => {
        e.preventDefault();
        const selectedClass = classroomSelect?.value || "";
        if (!selectedClass) return;

        const name = (document.getElementById("topicNameInput")?.value || "").trim();
        const rawScore = (scoreInputEl?.value || "").trim();
        const score = rawScore === "" ? null : clampScoreOrNull(rawScore);
        const struggling = Math.max(0, Number(strugglingInputEl?.value) || 0);
        const action = (document.getElementById("topicActionInput")?.value || "").trim();
        if (!name) return;

        const parsedMcqs = readMcqRows();
        if (parsedMcqs.error) {
            showToast(parsedMcqs.error, true);
            return;
        }

        const store = loadGapStore();
        if (!store.classes[selectedClass]) {
            store.classes[selectedClass] = { totalStudents: 0, topics: [] };
        }

        const topics = store.classes[selectedClass].topics;
        const nowIso = new Date().toISOString();

        if (editingTopicId) {
            const target = topics.find((t) => t.id === editingTopicId);
            if (target) {
                target.name = name;
                target.score = score;
                target.struggling = struggling;
                target.action = action;
                target.questions = parsedMcqs.questions;
                target.retestQuestions = parsedMcqs.retestQuestions;
                target.updatedAt = nowIso;
                // Do NOT set pendingRecoveryPush on edit so existing student quiz scores stay intact
            }
        } else {
            const newId = `topic-${Date.now()}`;
            topics.push({
                id: newId,
                recoveryId: newId,
                name,
                score,
                struggling,
                action,
                questions: parsedMcqs.questions,
                retestQuestions: parsedMcqs.retestQuestions,
                builtInMcqs: false,
                pendingRecoveryPush: true,
                updatedAt: nowIso
            });
        }

        saveGapStore(store, true);
        closeTopicModal();
        renderDashboard();
        const qTotal = parsedMcqs.questions.length + parsedMcqs.retestQuestions.length;
        showToast(
            qTotal > 0
                ? `Saved "${name}" (${qTotal} custom MCQ${qTotal === 1 ? "" : "s"}) — synced to Student!`
                : `Saved "${name}" — synced to Student!`
        );
    });

    function handleStudentSync() {
        const res = loadStudentResults();
        if (res?.updatedAt && res.updatedAt !== lastNotifiedStamp) {
            lastNotifiedStamp = res.updatedAt;
            const latest = res.history?.[0];
            if (latest) {
                showToast(`${getStudentLabel(res)} scored ${latest.pct}% (${latest.correct}/${latest.total}) on ${latest.topicName}!`);
            }
        }
        renderDashboard();
    }

    window.addEventListener("storage", (e) => {
        if (e.key === STORAGE_CLASSROOMS || e.key === STORAGE_ENROLLMENTS) {
            syncClassroomOptions();
            renderDashboard();
        } else if (e.key === STORAGE_RESULTS || e.key === STORAGE_LAST_STUDENT) {
            handleStudentSync();
        } else if (e.key === STORAGE_KNOWLEDGE_GAPS) {
            renderDashboard();
        }
    });

    if (syncChannel) {
        syncChannel.onmessage = (e) => {
            const topic = e?.data?.topic;
            if (topic === "recovery") handleStudentSync();
            else {
                syncClassroomOptions();
                renderDashboard();
            }
        };
    }

    classroomSelect?.addEventListener("change", renderDashboard);
    topicSearchInput?.addEventListener("input", renderDashboard);

    document.addEventListener("click", (e) => {
        const target = e.target;

        if (target.closest("#addMcqRowBtn")) {
            mcqRowsContainer?.appendChild(createMcqRow({ set: "A" }));
            return;
        }

        if (target.closest('[data-action="remove-mcq"]')) {
            target.closest(".mcq-builder-row")?.remove();
            return;
        }

        if (target.closest("#menuToggleBtn")) {
            e.stopPropagation();
            const willOpen = !navDrawer?.classList.contains("open");
            setDrawerOpen(willOpen);
            if (willOpen) { setPlusDropdownOpen(false); setProfileOpen(false); }
            return;
        }

        if (target.closest("#closeNavBtn, #drawerOverlay")) { setDrawerOpen(false); return; }

        if (target.closest("#logoutBtn")) {
            ["classioUser", "user", "classioCurrentUser", "currentUser"].forEach((k) => localStorage.removeItem(k));
            window.location.href = "../pages/login.html";
            return;
        }

        if (target.closest("#plusMenuBtn")) {
            e.stopPropagation();
            const willOpen = Boolean(plusDropdown?.hidden);
            setPlusDropdownOpen(willOpen);
            if (willOpen) { setDrawerOpen(false); setProfileOpen(false); }
            return;
        }

        if (target.closest("#profileBtn")) {
            e.stopPropagation();
            const willOpen = Boolean(profileDropdown?.hidden);
            setProfileOpen(willOpen);
            if (willOpen) { setDrawerOpen(false); setPlusDropdownOpen(false); }
            return;
        }

        const tabBtn = target.closest(".gap-tab-btn");
        if (tabBtn) {
            document.querySelectorAll(".gap-tab-btn").forEach((b) => b.classList.remove("active"));
            tabBtn.classList.add("active");
            activeFilter = tabBtn.dataset.filter || "all";
            renderDashboard();
            return;
        }

        if (target.closest("#openAddTopicBtn, #menuAddTopicBtn")) {
            openTopicModal(null);
            return;
        }

        const delBtn = target.closest("[data-delete-id]");
        if (delBtn) {
            const topicId = delBtn.dataset.deleteId;
            const selectedClass = classroomSelect?.value || "";
            const store = loadGapStore();
            const list = store.classes[selectedClass]?.topics || [];
            const topic = list.find((t) => t.id === topicId);
            if (topic && confirm(`Delete "${topic.name}" from Knowledge Gap Map?`)) {
                store.classes[selectedClass].topics = list.filter((t) => t.id !== topicId);
                saveGapStore(store, true);
                renderDashboard();
                showToast(`Deleted "${topic.name}".`);
            }
            return;
        }

        const editBtn = target.closest("[data-topic-id]");
        if (editBtn) {
            const topicId = editBtn.dataset.topicId;
            const selectedClass = classroomSelect?.value || "";
            const store = loadGapStore();
            const topic = (store.classes[selectedClass]?.topics || []).find((t) => t.id === topicId);
            if (topic) openTopicModal(topic);
            return;
        }

        if (target.classList?.contains("modal-overlay") || target.closest("#closeTopicModalBtn, #cancelTopicModalBtn")) {
            closeTopicModal();
            return;
        }

        if (plusDropdown && !plusDropdown.hidden && !plusDropdown.contains(target)) setPlusDropdownOpen(false);
        if (profileDropdown && !profileDropdown.hidden && !profileDropdown.contains(target)) setProfileOpen(false);
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            setDrawerOpen(false);
            setPlusDropdownOpen(false);
            setProfileOpen(false);
            closeTopicModal();
        }
    });

    const initialRes = loadStudentResults();
    if (initialRes?.updatedAt) lastNotifiedStamp = initialRes.updatedAt;

    syncClassroomOptions();
    renderDashboard();
});