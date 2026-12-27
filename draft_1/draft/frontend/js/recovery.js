document.addEventListener("DOMContentLoaded", () => {
    const STORAGE_SHARED_RECOVERY = "classio_shared_recovery_v1";
    const STORAGE_LEGACY_KEY = "classio_student_recovery_v1";
    const STORAGE_LAST_STUDENT = "classio_demo_active_student_v1";
    const STORAGE_KNOWLEDGE_GAPS = "classio_knowledge_gaps";

    // v3 keeps compatibility with the v3 knowledge-gap.js reader;
    // schemaVersion 4 clears old hardcoded unattempted scores automatically.
    const RESULTS_VERSION = 3;
    const SCHEMA_VERSION = 4;

    const TEACHER_LINK_MAP = {
        "java-3": "java-arrays",
        "dbms-2": "sql-queries",
        "dbms-3": "db-normalization",
        "web-3": "js-basics"
    };

    const REVERSE_TEACHER_MAP = {
        "java-arrays": "java-3",
        "sql-queries": "dbms-2",
        "db-normalization": "dbms-3",
        "js-basics": "web-3"
    };

    const syncChannel = (() => {
        try {
            return typeof BroadcastChannel !== "undefined"
                ? new BroadcastChannel("classio_demo_sync")
                : null;
        } catch {
            return null;
        }
    })();

    // All 5 default topics restored — zero hardcoded percentages (score starts null until attempted)
    const DEFAULT_TOPICS = [
        {
            id: "sql-queries",
            title: "SQL Queries",
            subject: "Database Management",
            score: null,
            previousScore: null,
            lastScore: null,
            attempts: 0,
            activity: "Practice SQL Basics and simple Query Problems",
            difficulty: "Hard",
            estMinutes: 25,
            status: "Pending",
            tip: "Focus on query execution order: FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY.",
            stepsDone: [false, false, false, false],
            revisePoints: [
                "SELECT chooses columns, FROM picks the table, and WHERE filters individual rows before grouping.",
                "Use GROUP BY with aggregate functions like COUNT(), SUM(), and AVG().",
                "Use HAVING (not WHERE) to filter grouped results after aggregation."
            ],
            learnNotes: [
                "INNER JOIN keeps only matching rows across both tables; LEFT JOIN keeps every row from the left table.",
                "Always qualify ambiguous column names using table aliases (e.g., s.name, c.title).",
                "Syntax example: SELECT dept, COUNT(*) FROM students GROUP BY dept HAVING COUNT(*) > 5;"
            ],
            questions: [
                {
                    prompt: "Which SQL clause filters grouped rows after GROUP BY?",
                    options: ["WHERE", "HAVING", "ORDER BY", "DISTINCT"],
                    correct: 1,
                    explanation: "HAVING runs after GROUP BY so it can filter aggregate values like COUNT(*) or AVG()."
                },
                {
                    prompt: "Which query retrieves all columns from a table named students?",
                    options: [
                        "SELECT * FROM students;",
                        "GET ALL students;",
                        "FETCH columns FROM students;",
                        "SHOW * IN students;"
                    ],
                    correct: 0,
                    explanation: "The asterisk (*) wildcard selects every column from the specified table."
                },
                {
                    prompt: "Which JOIN returns only rows that match in both tables?",
                    options: ["INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL OUTER JOIN"],
                    correct: 0,
                    explanation: "INNER JOIN discards unmatched rows and keeps only intersections between both tables."
                }
            ],
            retestQuestions: [
                {
                    prompt: "What is the correct order to write these SQL clauses?",
                    options: [
                        "SELECT, WHERE, FROM, ORDER BY",
                        "SELECT, FROM, WHERE, ORDER BY",
                        "FROM, SELECT, ORDER BY, WHERE",
                        "WHERE, FROM, SELECT, ORDER BY"
                    ],
                    correct: 1,
                    explanation: "A standard SQL query is written as SELECT columns FROM table WHERE condition ORDER BY column."
                },
                {
                    prompt: "Which SQL keyword removes duplicate rows from a query result?",
                    options: ["UNIQUE", "DISTINCT", "GROUP", "FILTER"],
                    correct: 1,
                    explanation: "SELECT DISTINCT returns only unique combinations of the selected columns."
                },
                {
                    prompt: "What does a LEFT JOIN do when a left-table row has no match in the right table?",
                    options: [
                        "Skips the row completely",
                        "Raises a SQL syntax error",
                        "Keeps the left row with NULL for right-table columns",
                        "Duplicates the last matched row"
                    ],
                    correct: 2,
                    explanation: "LEFT JOIN preserves every row from the left table and fills unmatched right columns with NULL."
                }
            ]
        },
        {
            id: "js-basics",
            title: "JavaScript",
            subject: "Web Development",
            score: null,
            previousScore: null,
            lastScore: null,
            attempts: 0,
            activity: "Practice JavaScript Basics and simple Problem Solving",
            difficulty: "Medium",
            estMinutes: 20,
            status: "Pending",
            tip: "Master strict equality (===), const/let scoping, and array helpers like map() and filter().",
            stepsDone: [false, false, false, false],
            revisePoints: [
                "Prefer const by default and let when a value needs to be reassigned; avoid var in modern JS.",
                "Always use === instead of == so JavaScript does not silently convert types.",
                "Functions are values: you can store them in variables and pass them as callbacks."
            ],
            learnNotes: [
                "map() returns a brand-new array of transformed elements; forEach() returns undefined.",
                "filter() keeps only items where the callback returns true.",
                "Syntax example: const doubled = [1, 2, 3].map(n => n * 2); // [2, 4, 6]"
            ],
            questions: [
                {
                    prompt: "Which array method returns a new array transformed from every element?",
                    options: ["forEach()", "filter()", "map()", "push()"],
                    correct: 2,
                    explanation: "map() transforms each item and returns a new array of the same length."
                },
                {
                    prompt: "What does the strict equality operator (===) check?",
                    options: [
                        "Value only",
                        "Both value and data type",
                        "Reference address only",
                        "Case sensitivity only"
                    ],
                    correct: 1,
                    explanation: "=== checks value and type without performing type coercion (e.g., 5 === '5' is false)."
                },
                {
                    prompt: "Which keyword declares a block-scoped variable that cannot be reassigned?",
                    options: ["var", "let", "const", "static"],
                    correct: 2,
                    explanation: "const creates a block-scoped binding that prevents reassignment."
                }
            ],
            retestQuestions: [
                {
                    prompt: "Which array method keeps only elements that pass a test condition?",
                    options: ["map()", "filter()", "forEach()", "join()"],
                    correct: 1,
                    explanation: "filter() returns a new array containing only items where the callback returns true."
                },
                {
                    prompt: "What does forEach() return after iterating over an array?",
                    options: [
                        "A new transformed array",
                        "The last element",
                        "undefined",
                        "The array length"
                    ],
                    correct: 2,
                    explanation: "forEach() runs side effects for each element and always returns undefined."
                },
                {
                    prompt: "What does 5 === '5' evaluate to in JavaScript?",
                    options: ["true", "false", "null", "TypeError"],
                    correct: 1,
                    explanation: "Strict equality sees a number vs. a string, so it returns false with no type coercion."
                }
            ]
        },
        {
            id: "java-arrays",
            title: "Arrays",
            subject: "Java Programming",
            score: null,
            previousScore: null,
            lastScore: null,
            attempts: 0,
            activity: "Practice Array Basics and simple Array Problems",
            difficulty: "Medium",
            estMinutes: 20,
            status: "Pending",
            tip: "Trace array indices on paper from 0 to length - 1 to stop off-by-one crashes.",
            stepsDone: [false, false, false, false],
            revisePoints: [
                "Java arrays have a fixed size set at creation and use zero-based indexing (0 to length - 1).",
                "Use arr.length (a field, no parentheses) to get the element count.",
                "Loop safely with for (int i = 0; i < arr.length; i++) or an enhanced for-each loop."
            ],
            learnNotes: [
                "Accessing index arr.length or a negative index throws ArrayIndexOutOfBoundsException at runtime.",
                "Arrays store elements of the same data type in contiguous logical order.",
                "Syntax example: int[] nums = {10, 20, 30}; System.out.println(nums[1]); // 20"
            ],
            questions: [
                {
                    prompt: "Given int[] arr = {10, 20, 30, 40}; what is arr[2]?",
                    options: ["10", "20", "30", "40"],
                    correct: 2,
                    explanation: "Arrays are zero-indexed: arr[0]=10, arr[1]=20, arr[2]=30."
                },
                {
                    prompt: "How do you get the number of elements in a Java array named arr?",
                    options: ["arr.size()", "arr.length", "arr.length()", "arr.count"],
                    correct: 1,
                    explanation: "In Java, arrays expose a final field called length without parentheses."
                },
                {
                    prompt: "What happens if you access index 5 of a 5-element Java array?",
                    options: [
                        "ArrayIndexOutOfBoundsException",
                        "NullPointerException",
                        "Returns 0 silently",
                        "Syntax error"
                    ],
                    correct: 0,
                    explanation: "Valid indices for a 5-element array are 0 through 4; index 5 throws ArrayIndexOutOfBoundsException."
                }
            ],
            retestQuestions: [
                {
                    prompt: "What are the valid indices for a Java array of length 8?",
                    options: ["1 to 8", "0 to 8", "0 to 7", "1 to 7"],
                    correct: 2,
                    explanation: "Zero-based indexing means an 8-element array uses indices 0 through 7."
                },
                {
                    prompt: "What is the default value of elements in a new int[4] array in Java?",
                    options: ["null", "0", "-1", "Garbage memory value"],
                    correct: 1,
                    explanation: "Java automatically initializes numeric primitive arrays like int[] with 0."
                },
                {
                    prompt: "Given int[][] grid = {{1, 2}, {3, 4}, {5, 6}}; what is grid[2][0]?",
                    options: ["2", "3", "5", "6"],
                    correct: 2,
                    explanation: "Row index 2 is {5, 6}, and column index 0 of that row is 5."
                }
            ]
        },
        {
            id: "db-normalization",
            title: "Normalization",
            subject: "Database Management",
            score: null,
            previousScore: null,
            lastScore: null,
            attempts: 0,
            activity: "Break sample unnormalized tables into 1NF, 2NF, and 3NF",
            difficulty: "Medium",
            estMinutes: 20,
            status: "Pending",
            tip: "Remember the shortcut: each normal form removes one specific kind of redundancy.",
            stepsDone: [false, false, false, false],
            revisePoints: [
                "1NF requires atomic (single, indivisible) values in each cell and no repeating column groups.",
                "2NF requires 1NF and removes partial dependencies on part of a composite primary key.",
                "3NF requires 2NF and removes transitive dependencies between non-key columns."
            ],
            learnNotes: [
                "Update anomalies happen when duplicated data gets changed in one row but not another.",
                "Split dependent attributes into their own lookup table linked via a foreign key.",
                "Classic mantra: 'The key, the whole key, and nothing but the key.'"
            ],
            questions: [
                {
                    prompt: "A table satisfies First Normal Form (1NF) when it has:",
                    options: [
                        "No foreign keys",
                        "Atomic (single) values in every cell",
                        "At least three tables",
                        "Only numeric columns"
                    ],
                    correct: 1,
                    explanation: "1NF eliminates multi-valued cells and repeating groups so every cell holds one value."
                },
                {
                    prompt: "Second Normal Form (2NF) removes which dependency?",
                    options: [
                        "Partial dependency on part of a composite key",
                        "Primary key indexing",
                        "Foreign key constraints",
                        "Nullable column rules"
                    ],
                    correct: 0,
                    explanation: "Every non-key attribute in 2NF must depend on the entire composite primary key."
                },
                {
                    prompt: "Third Normal Form (3NF) specifically eliminates:",
                    options: [
                        "Multi-valued cells",
                        "Composite primary keys",
                        "Transitive dependency between non-key attributes",
                        "Duplicate table names"
                    ],
                    correct: 2,
                    explanation: "In 3NF, non-key columns cannot depend on other non-key columns."
                }
            ],
            retestQuestions: [
                {
                    prompt: "Storing 'Java, SQL' inside a single skills cell violates which normal form?",
                    options: ["1NF", "2NF", "3NF", "None"],
                    correct: 0,
                    explanation: "1NF requires atomic single values in every cell, not comma-separated lists."
                },
                {
                    prompt: "With composite PK (student_id, course_id), if student_name depends only on student_id, which form is violated?",
                    options: ["1NF", "2NF", "Only BCNF", "None"],
                    correct: 1,
                    explanation: "A non-key column depending on only part of a composite primary key is a partial dependency, violating 2NF."
                },
                {
                    prompt: "If student_id -> dept_id and dept_id -> dept_head in one table, what is student_id -> dept_head called?",
                    options: [
                        "Atomic dependency",
                        "Partial dependency",
                        "Transitive dependency",
                        "Reflexive error"
                    ],
                    correct: 2,
                    explanation: "When one non-key attribute determines another non-key attribute, it forms a transitive dependency."
                }
            ]
        },
        {
            id: "dom-manipulation",
            title: "DOM Manipulation",
            subject: "Web Development",
            score: null,
            previousScore: null,
            lastScore: null,
            attempts: 0,
            activity: "Select elements, handle events, and update text dynamically",
            difficulty: "Easy",
            estMinutes: 15,
            status: "Pending",
            tip: "Use textContent instead of innerHTML whenever inserting plain text for both speed and safety.",
            stepsDone: [false, false, false, false],
            revisePoints: [
                "The DOM represents HTML tags as a tree of JavaScript objects you can query and update.",
                "querySelector() grabs the first matching element; querySelectorAll() returns a NodeList of all matches.",
                "Keep JavaScript behavior decoupled from HTML by attaching events with addEventListener()."
            ],
            learnNotes: [
                "addEventListener('click', fn) allows multiple listeners on the same element without overwriting.",
                "Use element.classList.add(), remove(), or toggle() to switch CSS states cleanly.",
                "Syntax example: btn.addEventListener('click', () => msg.textContent = 'Saved!');"
            ],
            questions: [
                {
                    prompt: "Which method returns the first element matching a CSS selector?",
                    options: [
                        "document.querySelector()",
                        "document.querySelectorAll()",
                        "document.getElementsByClassName()",
                        "document.createElement()"
                    ],
                    correct: 0,
                    explanation: "querySelector() returns only the first matching Element (or null if none matches)."
                },
                {
                    prompt: "Which property updates plain text safely without parsing HTML tags?",
                    options: ["innerHTML", "textContent", "outerHTML", "value"],
                    correct: 1,
                    explanation: "textContent escapes text directly and avoids unintended HTML injection."
                },
                {
                    prompt: "Which method attaches a click handler without overwriting existing handlers?",
                    options: [
                        "element.onclick = fn",
                        "element.listen('click', fn)",
                        "element.addEventListener('click', fn)",
                        "element.bindClick(fn)"
                    ],
                    correct: 2,
                    explanation: "addEventListener() supports multiple listeners on the same event type."
                }
            ],
            retestQuestions: [
                {
                    prompt: "What does document.querySelectorAll('.card') return?",
                    options: [
                        "Only the first matching element",
                        "A NodeList of all matching elements",
                        "A single CSS string",
                        "A boolean"
                    ],
                    correct: 1,
                    explanation: "querySelectorAll() returns a static NodeList containing every element that matches the selector."
                },
                {
                    prompt: "Which line cleanly toggles the CSS class 'active' on btn?",
                    options: [
                        "btn.classList.toggle('active')",
                        "btn.style.toggle('active')",
                        "btn.toggleClass = 'active'",
                        "btn.className.add('active')"
                    ],
                    correct: 0,
                    explanation: "classList.toggle() adds the class if missing and removes it if already present."
                },
                {
                    prompt: "Which method creates a new HTML element before you insert it into the DOM?",
                    options: [
                        "document.addElement('div')",
                        "document.createElement('div')",
                        "document.queryElement('div')",
                        "document.newTag('div')"
                    ],
                    correct: 1,
                    explanation: "document.createElement(tagName) builds a detached DOM element ready to configure and append."
                }
            ]
        }
    ];

    const STEP_DEFS = [
        {
            index: 0,
            title: "Step 1: Revise",
            description: "Review the core concepts and prerequisites of this topic.",
            actionLabel: "Open Revision Notes",
            doneLabel: "Review Again",
            metaTag: "5 min read"
        },
        {
            index: 1,
            title: "Step 2: Learn",
            description: "Study practical syntax, rules, and examples from recommended notes.",
            actionLabel: "Open Study Notes",
            doneLabel: "Review Notes",
            metaTag: "Key examples"
        },
        {
            index: 2,
            title: "Step 3: Practice",
            description: "Solve 3 guided questions (Set A) to reinforce your understanding.",
            actionLabel: "Start Practice (Set A)",
            doneLabel: "Practice Again",
            metaTag: "Set A • 3 questions"
        },
        {
            index: 3,
            title: "Step 4: Retest",
            description: "Take a fresh 3-question quiz (Set B) and sync your earned score to Teacher.",
            actionLabel: "Take Retest (Set B)",
            doneLabel: "Retest Again",
            metaTag: "Set B • Target: 80%+"
        }
    ];

    // ---------- Utility Helpers ----------
    const cloneDefaults = () => JSON.parse(JSON.stringify(DEFAULT_TOPICS));

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[ch]));
    }

    function setElText(el, value) {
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

    function clampScore(val) {
        if (val === null || val === undefined || val === "") return null;
        const n = Number(val);
        if (!Number.isFinite(n)) return null;
        return Math.min(100, Math.max(0, Math.round(n)));
    }

    function hasTopicAttempt(topic) {
        return Boolean(topic && Number(topic.attempts) > 0 && topic.score !== null && topic.score !== undefined);
    }

    function shuffleArray(list) {
        const copy = [...list];
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    function isValidQuestion(q) {
        if (!q || typeof q.prompt !== "string" || !q.prompt.trim()) return false;
        if (!Array.isArray(q.options) || q.options.length < 2) return false;
        if (q.correct === null || q.correct === "" || typeof q.correct === "boolean") return false;
        const c = Number(q.correct);
        return Number.isInteger(c) && c >= 0 && c < q.options.length;
    }

    function prepareQuizQuestions(topic, mode) {
        const setA = Array.isArray(topic.questions) ? topic.questions.filter(isValidQuestion) : [];
        const setB = Array.isArray(topic.retestQuestions) ? topic.retestQuestions.filter(isValidQuestion) : [];

        let pool = setA;
        if (mode === "retest") pool = setB.length ? setB : setA;
        else if (mode === "mixed") pool = shuffleArray([...setA, ...setB]);

        return pool.map((q) => {
            const tagged = shuffleArray(q.options.map((text, idx) => ({ text, isCorrect: idx === Number(q.correct) })));
            return {
                prompt: q.prompt,
                options: tagged.map((o) => o.text),
                correct: tagged.findIndex((o) => o.isCorrect),
                explanation: q.explanation || ""
            };
        });
    }

    function getSeverityInfo(score) {
        if (score === null || score === undefined) {
            return { key: "unattempted", label: "Not Started", badgeClass: "is-needs-work", cardClass: "" };
        }
        if (score >= 80) return { key: "mastered", label: "Mastered", badgeClass: "is-mastered", cardClass: "is-mastered" };
        if (score >= 60) return { key: "improving", label: "Improving", badgeClass: "is-improving", cardClass: "is-improving" };
        if (score >= 40) return { key: "needs-work", label: "Needs Work", badgeClass: "is-needs-work", cardClass: "" };
        return { key: "critical", label: "Critical", badgeClass: "is-critical", cardClass: "is-critical" };
    }

    function getDifficultyClass(diff) {
        const lower = String(diff || "").toLowerCase();
        if (lower === "easy") return "is-easy";
        if (lower === "hard") return "is-hard";
        return "is-medium";
    }

    function getStatusBadgeClass(status) {
        if (status === "Completed") return "status-badge on-track";
        if (status === "In Progress") return "status-badge borderline";
        return "status-badge absent";
    }

    function broadcastSync(topic = "recovery") {
        try {
            syncChannel?.postMessage({ topic, at: Date.now() });
        } catch {
            // BroadcastChannel unavailable
        }
    }

    function normalizeTopic(raw, fallbackIdx = 0, stripUnattemptedScore = false) {
        const title = String(raw?.title || raw?.name || `Topic ${fallbackIdx + 1}`).trim();
        const subject = String(raw?.subject || "General").trim();
        const id = String(
            raw?.id ||
            title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") ||
            `topic-${Date.now()}-${fallbackIdx}`
        );

        const defaultMatch = DEFAULT_TOPICS.find((d) => d.id === id) || null;
        const attempts = Math.max(0, Number(raw?.attempts) || 0);
        const keepScore = attempts > 0 || !stripUnattemptedScore;

        const score = keepScore && attempts > 0 ? clampScore(raw?.score) : null;
        const previousScore = keepScore && attempts > 0 ? clampScore(raw?.previousScore) : null;
        const lastScore = keepScore && attempts > 0 ? clampScore(raw?.lastScore) : null;

        const rawSteps = Array.isArray(raw?.stepsDone)
            ? [0, 1, 2, 3].map((i) => Boolean(raw.stepsDone[i]))
            : [false, false, false, false];
        const stepsDone = stripUnattemptedScore && attempts === 0
            ? [false, false, false, false]
            : rawSteps;

        const status = stripUnattemptedScore && attempts === 0 && !stepsDone.some(Boolean)
            ? "Pending"
            : (["Pending", "In Progress", "Completed"].includes(raw?.status) ? raw.status : "Pending");

        const fallbackRevise = [
            `Review the core definitions and goals behind ${title}.`,
            `Connect ${title} concepts back to your ${subject} class notes.`,
            "List the top 2–3 mistakes you want to avoid on the quiz."
        ];
        const fallbackLearn = [
            `Break ${title} into small, repeatable examples you can trace step by step.`,
            `Compare a correct worked example with a common pitfall in ${subject}.`,
            "Summarize the key rule in one sentence before attempting the practice quiz."
        ];
        const fallbackPracticeQuestions = [
            {
                prompt: `What is the primary focus when reviewing "${title}" in ${subject}?`,
                options: [
                    "Understanding core rules and applying them to examples",
                    "Skipping prerequisites completely",
                    "Memorizing unrelated topics",
                    "Ignoring error cases"
                ],
                correct: 0,
                explanation: `Strong mastery of ${title} comes from understanding core rules and testing them on examples.`
            },
            {
                prompt: `Which habit helps catch mistakes earliest while practicing ${title}?`,
                options: [
                    "Guessing without checking output",
                    "Tracing each step on paper or sample input",
                    "Rushing straight to the final test",
                    "Never reviewing explanations"
                ],
                correct: 1,
                explanation: "Step-by-step tracing exposes edge cases and conceptual gaps early."
            },
            {
                prompt: `What target score marks "${title}" as Mastered in ClassIO Learning Recovery?`,
                options: ["40%+", "50%+", "65%+", "80%+"],
                correct: 3,
                explanation: "Topics reach Mastered status once your quiz score hits 80% or higher."
            }
        ];
        const fallbackRetestQuestions = [
            {
                prompt: `After revising "${title}", what is the best way to confirm you truly understand it?`,
                options: [
                    "Solving a new problem without looking at notes",
                    "Re-reading the title once",
                    "Copying an old solution verbatim",
                    "Skipping straight to the next chapter"
                ],
                correct: 0,
                explanation: "Active recall on an unseen problem reveals real mastery far better than passive re-reading."
            },
            {
                prompt: `If you get a question wrong while reviewing ${subject}, what should you check first?`,
                options: [
                    "Why the wrong option felt tempting vs. the correct rule",
                    "Only the final score percentage",
                    "Nothing — move on immediately",
                    "Whether the topic name is spelled right"
                ],
                correct: 0,
                explanation: "Comparing your mistake against the rule prevents repeating the same misconception."
            },
            {
                prompt: `Which study workflow matches ClassIO's 4-step recovery path for "${title}"?`,
                options: [
                    "Retest -> Skip -> Guess -> Repeat",
                    "Revise -> Learn -> Practice -> Retest",
                    "Memorize -> Ignore -> Submit -> Forget",
                    "Quiz -> Stop -> Close tab -> Done"
                ],
                correct: 1,
                explanation: "ClassIO builds mastery step-by-step: Revise, Learn, Practice, and then Retest."
            }
        ];

        const customA = Array.isArray(raw?.questions) ? raw.questions.filter(isValidQuestion) : [];
        const customB = Array.isArray(raw?.retestQuestions) ? raw.retestQuestions.filter(isValidQuestion) : [];

        return {
            id,
            title,
            subject,
            score,
            previousScore,
            lastScore,
            lastCorrect: attempts > 0 && raw?.lastCorrect != null ? Number(raw.lastCorrect) : null,
            lastTotal: attempts > 0 && raw?.lastTotal != null ? Number(raw.lastTotal) : null,
            attempts,
            activity: String(raw?.activity || defaultMatch?.activity || `Review notes and solve practice problems on ${title}`).trim(),
            difficulty: String(raw?.difficulty || defaultMatch?.difficulty || "Medium").trim(),
            estMinutes: Math.max(5, Number(raw?.estMinutes) || defaultMatch?.estMinutes || 20),
            status,
            tip: String(raw?.tip || defaultMatch?.tip || `Focus on fundamentals of ${title} and aim for 80%+ on the retest.`).trim(),
            stepsDone,
            revisePoints: Array.isArray(raw?.revisePoints) && raw.revisePoints.length
                ? raw.revisePoints
                : (defaultMatch?.revisePoints || fallbackRevise),
            learnNotes: Array.isArray(raw?.learnNotes) && raw.learnNotes.length
                ? raw.learnNotes
                : (defaultMatch?.learnNotes || fallbackLearn),
            questions: customA.length
                ? customA
                : (defaultMatch?.questions ? JSON.parse(JSON.stringify(defaultMatch.questions)) : fallbackPracticeQuestions),
            retestQuestions: customB.length
                ? customB
                : (defaultMatch?.retestQuestions ? JSON.parse(JSON.stringify(defaultMatch.retestQuestions)) : fallbackRetestQuestions),
            assignedByTeacher: Boolean(raw?.assignedByTeacher),
            updatedAt: raw?.updatedAt || ""
        };
    }

    // ---------- Role-Safe User Profile ----------
    function resolveCurrentUser() {
        const primary = readJson("classioUser", null) || readJson("user", null);
        if (primary && (primary.name || primary.email)) {
            const roleLower = String(primary.role || "").toLowerCase();
            if (!roleLower || roleLower === "student") {
                return {
                    name: String(primary.name || primary.fullName || "Demo Student").trim(),
                    email: String(primary.email || "student@classio.learning").trim().toLowerCase(),
                    role: String(primary.role || "Student").trim()
                };
            }
        }

        const legacy = readJson("classioCurrentUser", null) || readJson("currentUser", null);
        if (legacy && typeof legacy === "object") {
            const roleLower = String(legacy.role || "").toLowerCase();
            if (!roleLower || roleLower.includes("student")) {
                return {
                    name: String(legacy.name || legacy.fullName || "Demo Student").trim(),
                    email: String(legacy.email || "student@classio.learning").trim().toLowerCase(),
                    role: String(legacy.role || "Student").trim()
                };
            }
        }

        return {
            name: "Demo Student",
            email: "student@classio.learning",
            role: "Student"
        };
    }

    const currentUser = resolveCurrentUser();
    try {
        localStorage.setItem(
            STORAGE_LAST_STUDENT,
            JSON.stringify({ name: currentUser.name, email: currentUser.email })
        );
    } catch {
        // Ignore storage error
    }

    // ---------- Shared State ----------
    function createFreshState() {
        return {
            version: RESULTS_VERSION,
            schemaVersion: SCHEMA_VERSION,
            topics: cloneDefaults().map((t, i) => normalizeTopic(t, i, false)),
            resultsByTopic: {},
            history: [],
            questionsSolved: 0,
            selectedTopicId: "sql-queries",
            studentName: currentUser.name,
            studentEmail: currentUser.email,
            updatedBy: "student",
            updatedAt: new Date().toISOString()
        };
    }

    function buildResultsByTopic(topics) {
        const map = {};
        topics.forEach((t) => {
            if (!hasTopicAttempt(t)) return;
            const entry = {
                topicId: t.id,
                topicName: t.title,
                subject: t.subject,
                latestPct: t.lastScore ?? t.score,
                bestPct: t.score,
                lastCorrect: t.lastCorrect ?? 0,
                lastTotal: t.lastTotal ?? 0,
                attempts: Number(t.attempts) || 0,
                updatedAt: t.updatedAt || new Date().toISOString()
            };
            map[t.id] = entry;
            if (REVERSE_TEACHER_MAP[t.id]) {
                map[REVERSE_TEACHER_MAP[t.id]] = { ...entry, topicId: REVERSE_TEACHER_MAP[t.id] };
            }
        });
        return map;
    }

    function loadState() {
        const parsed = readJson(STORAGE_SHARED_RECOVERY, null) || readJson(STORAGE_LEGACY_KEY, null);
        if (!parsed || typeof parsed !== "object") {
            return { state: createFreshState(), migrated: true };
        }

        const isOldSchema = parsed.schemaVersion !== SCHEMA_VERSION;
        const incomingTopics = Array.isArray(parsed.topics) && parsed.topics.length > 0
            ? parsed.topics
            : cloneDefaults();

        const normalizedTopics = incomingTopics.map((t, i) => normalizeTopic(t, i, isOldSchema));

        // Guarantee all 5 default topics are present even if coming from a v3 store
        const seenIds = new Set(normalizedTopics.map((t) => t.id));
        cloneDefaults().forEach((def, idx) => {
            if (!seenIds.has(def.id)) {
                normalizedTopics.push(normalizeTopic(def, normalizedTopics.length + idx, false));
            }
        });

        // Reconcile any scores recorded in v3 resultsByTopic
        if (parsed.resultsByTopic && typeof parsed.resultsByTopic === "object") {
            normalizedTopics.forEach((t) => {
                const stat = parsed.resultsByTopic[t.id] || parsed.resultsByTopic[REVERSE_TEACHER_MAP[t.id]];
                if (stat && Number(stat.attempts) > 0 && Number(stat.attempts) >= t.attempts) {
                    t.score = clampScore(stat.bestPct);
                    t.lastScore = clampScore(stat.latestPct);
                    t.lastCorrect = Number(stat.lastCorrect) || t.lastCorrect;
                    t.lastTotal = Number(stat.lastTotal) || t.lastTotal;
                    t.attempts = Number(stat.attempts) || t.attempts;
                    if (t.score !== null && t.score >= 80) t.status = "Completed";
                }
            });
        }

        const selectedExists = normalizedTopics.some((t) => t.id === parsed.selectedTopicId);

        return {
            migrated: isOldSchema || !Array.isArray(parsed.topics) || parsed.topics.length === 0,
            state: {
                version: RESULTS_VERSION,
                schemaVersion: SCHEMA_VERSION,
                topics: normalizedTopics,
                resultsByTopic: buildResultsByTopic(normalizedTopics),
                history: Array.isArray(parsed.history) ? parsed.history : [],
                questionsSolved: isOldSchema
                    ? normalizedTopics.reduce((acc, t) => acc + (Number(t.attempts) > 0 && t.lastTotal ? Number(t.attempts) * Number(t.lastTotal) : 0), 0)
                    : Math.max(0, Number(parsed.questionsSolved) || 0),
                selectedTopicId: selectedExists ? parsed.selectedTopicId : normalizedTopics[0].id,
                studentName: parsed.studentName || currentUser.name,
                studentEmail: parsed.studentEmail || currentUser.email,
                updatedBy: parsed.updatedBy || "student",
                updatedAt: parsed.updatedAt || new Date().toISOString()
            }
        };
    }

    let { state, migrated } = loadState();

    function saveState(shouldBroadcast = true, updatedBy = "student") {
        state.version = RESULTS_VERSION;
        state.schemaVersion = SCHEMA_VERSION;
        state.resultsByTopic = buildResultsByTopic(state.topics);
        state.studentName = currentUser.name;
        state.studentEmail = currentUser.email;
        state.updatedBy = updatedBy;
        state.updatedAt = new Date().toISOString();

        try {
            const serialized = JSON.stringify(state);
            localStorage.setItem(STORAGE_SHARED_RECOVERY, serialized);
            localStorage.setItem(STORAGE_LEGACY_KEY, serialized);
        } catch {
            // Storage unavailable or full; keep working in memory
        }

        if (shouldBroadcast) broadcastSync("recovery");
    }

    // Pulls custom Teacher-added topics & MCQs from classio_knowledge_gaps (supports flat or v3 shape)
    function syncFromKnowledgeGaps(notify = false) {
        const raw = readJson(STORAGE_KNOWLEDGE_GAPS, null);
        if (!raw || typeof raw !== "object") return false;

        const classesMap = raw.version === RESULTS_VERSION && raw.classes && typeof raw.classes === "object"
            ? raw.classes
            : raw;

        let changed = false;
        let lastTitle = "";
        const nowIso = new Date().toISOString();

        Object.entries(classesMap).forEach(([className, classData]) => {
            if (!classData || !Array.isArray(classData.topics)) return;

            classData.topics.forEach((gTopic) => {
                if (!gTopic || !gTopic.name) return;

                const linkedId = gTopic.recoveryId || TEACHER_LINK_MAP[gTopic.id];
                const lowerName = String(gTopic.name).trim().toLowerCase();
                const isDefaultPlaceholder = lowerName === "core fundamentals" && !gTopic.pendingRecoveryPush;
                if (isDefaultPlaceholder) return;

                const existing =
                    (linkedId && state.topics.find((t) => t.id === linkedId)) ||
                    state.topics.find((t) => t.id === gTopic.id) ||
                    state.topics.find((t) => String(t.title || "").trim().toLowerCase() === lowerName);

                const customA = Array.isArray(gTopic.questions) ? gTopic.questions.filter(isValidQuestion) : [];
                const customB = Array.isArray(gTopic.retestQuestions) ? gTopic.retestQuestions.filter(isValidQuestion) : [];

                if (existing) {
                    let topicChanged = false;
                    if (customA.length && JSON.stringify(existing.questions) !== JSON.stringify(customA)) {
                        existing.questions = customA;
                        topicChanged = true;
                    }
                    if (customB.length && JSON.stringify(existing.retestQuestions) !== JSON.stringify(customB)) {
                        existing.retestQuestions = customB;
                        topicChanged = true;
                    }
                    if (gTopic.pendingRecoveryPush) {
                        existing.score = null;
                        existing.previousScore = null;
                        existing.lastScore = null;
                        existing.lastCorrect = null;
                        existing.lastTotal = null;
                        existing.attempts = 0;
                        existing.status = "Pending";
                        existing.stepsDone = [false, false, false, false];
                        existing.assignedByTeacher = true;
                        if (gTopic.action) {
                            existing.activity = String(gTopic.action).trim();
                            existing.tip = String(gTopic.action).trim();
                        }
                        existing.updatedAt = nowIso;
                        gTopic.pendingRecoveryPush = false;
                        gTopic.recoveryId = existing.id;
                        topicChanged = true;
                    }
                    if (topicChanged) {
                        changed = true;
                        lastTitle = existing.title;
                    }
                } else if (gTopic.pendingRecoveryPush || customA.length > 0 || customB.length > 0 || !TEACHER_LINK_MAP[gTopic.id]) {
                    // Only import genuine teacher-created topics (skip hardcoded unlinked Teacher defaults unless pushed)
                    const isTeacherDefaultId = /^(java|dbms|web)-\d+$/.test(String(gTopic.id || ""));
                    if (isTeacherDefaultId && !gTopic.pendingRecoveryPush) return;

                    const added = normalizeTopic({
                        id: gTopic.recoveryId || gTopic.id,
                        title: gTopic.name,
                        subject: className,
                        activity: gTopic.action || `Review notes and solve practice problems on ${gTopic.name}`,
                        tip: gTopic.note || gTopic.action || `Focus on fundamentals of ${gTopic.name} and aim for 80%+ on the retest.`,
                        questions: customA,
                        retestQuestions: customB,
                        assignedByTeacher: true,
                        attempts: 0,
                        score: null,
                        status: "Pending",
                        stepsDone: [false, false, false, false],
                        updatedAt: nowIso
                    }, state.topics.length, true);

                    state.topics.push(added);
                    gTopic.pendingRecoveryPush = false;
                    gTopic.recoveryId = added.id;
                    changed = true;
                    lastTitle = added.title;
                }
            });
        });

        if (changed) {
            try {
                localStorage.setItem(STORAGE_KNOWLEDGE_GAPS, JSON.stringify(raw));
            } catch {
                // Ignore storage error
            }
            saveState(true, "teacher");
            if (notify && lastTitle) {
                showToast(`Synced "${lastTitle}" from Teacher Knowledge Gap Map!`);
            }
        }
        return changed;
    }

    // ---------- DOM Refs ----------
    const refs = {
        hamburgerBtn: document.getElementById("hamburgerBtn"),
        navDrawer: document.getElementById("navDrawer"),
        drawerBackdrop: document.getElementById("drawerBackdrop"),
        drawerCloseBtn: document.getElementById("drawerCloseBtn"),
        drawerLogoutBtn: document.getElementById("drawerLogoutBtn"),
        profileBtn: document.getElementById("profileBtn"),
        profileDropdown: document.getElementById("profileDropdown"),
        topbarAvatar: document.getElementById("topbarAvatar"),
        dropdownAvatar: document.getElementById("dropdownAvatar"),
        dropdownName: document.getElementById("dropdownName"),
        dropdownRole: document.getElementById("dropdownRole"),
        dropdownEmail: document.getElementById("dropdownEmail"),
        drawerAvatar: document.getElementById("drawerAvatar"),
        drawerName: document.getElementById("drawerName"),
        drawerEmail: document.getElementById("drawerEmail"),

        heroStartBtn: document.getElementById("heroStartBtn"),
        heroRetestBtn: document.getElementById("heroRetestBtn"),
        readinessScoreValue: document.getElementById("readinessScoreValue"),
        readinessStatusBadge: document.getElementById("readinessStatusBadge"),

        recoveryAlertStrip: document.getElementById("recoveryAlertStrip"),
        recoveryAlertBadge: document.getElementById("recoveryAlertBadge"),
        recoveryAlertText: document.getElementById("recoveryAlertText"),
        recoveryAlertLink: document.getElementById("recoveryAlertLink"),

        weakTopicsMeta: document.getElementById("weakTopicsMeta"),
        weakTopicsGrid: document.getElementById("weakTopicsGrid"),
        weakTopicsEmpty: document.getElementById("weakTopicsEmpty"),

        pathSection: document.getElementById("recoveryPathSection"),
        pathTopicLabel: document.getElementById("pathTopicLabel"),
        pathProgressMeta: document.getElementById("pathProgressMeta"),
        pathTopicSwitcher: document.getElementById("pathTopicSwitcher"),
        pathTimeline: document.getElementById("pathTimeline"),

        practiceFilterGroup: document.getElementById("practiceFilterGroup"),
        practiceGrid: document.getElementById("practiceGrid"),
        practiceTableBody: document.getElementById("practiceTableBody"),
        practiceEmpty: document.getElementById("practiceEmpty"),

        studyModal: document.getElementById("studyModal"),
        studyModalEyebrow: document.getElementById("studyModalEyebrow"),
        studyModalTitle: document.getElementById("studyModalTitle"),
        studyModalSubtitle: document.getElementById("studyModalSubtitle"),
        studyModalBody: document.getElementById("studyModalBody"),
        studyModalClose: document.getElementById("studyModalClose"),
        studyModalCancel: document.getElementById("studyModalCancel"),
        studyModalCompleteBtn: document.getElementById("studyModalCompleteBtn"),

        quizModal: document.getElementById("quizModal"),
        quizModalEyebrow: document.getElementById("quizModalEyebrow"),
        quizModalTitle: document.getElementById("quizModalTitle"),
        quizModalMeta: document.getElementById("quizModalMeta"),
        quizSetSwitcher: document.getElementById("quizSetSwitcher"),
        quizModalForm: document.getElementById("quizModalForm"),
        quizQuestionsContainer: document.getElementById("quizQuestionsContainer"),
        quizResultBox: document.getElementById("quizResultBox"),
        quizModalClose: document.getElementById("quizModalClose"),
        quizModalCancel: document.getElementById("quizModalCancel"),
        quizRetryBtn: document.getElementById("quizRetryBtn"),
        quizSubmitBtn: document.getElementById("quizSubmitBtn"),

        toast: document.getElementById("classioToast")
    };

    let practiceFilter = "all";
    let activeStudyContext = null; // { topicId, stepIndex }
    let activeQuizContext = null;  // { topicId, mode, questions }
    let toastTimer = null;

    // ---------- UI Helpers ----------
    function showToast(message, isError = false) {
        if (!refs.toast) return;
        refs.toast.textContent = message;
        refs.toast.classList.toggle("is-error", isError);
        refs.toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { refs.toast.hidden = true; }, 3200);
    }

    function loadProfileDisplay() {
        const initial = currentUser.name.charAt(0).toUpperCase() || "S";
        const roleLabel = /account$/i.test(currentUser.role)
            ? currentUser.role
            : `${currentUser.role} Account`;

        setElText(refs.topbarAvatar, initial);
        setElText(refs.dropdownAvatar, initial);
        setElText(refs.drawerAvatar, initial);
        setElText(refs.dropdownName, currentUser.name);
        setElText(refs.drawerName, currentUser.name);
        setElText(refs.dropdownRole, roleLabel);
        setElText(refs.dropdownEmail, currentUser.email);
        setElText(refs.drawerEmail, currentUser.email);
    }

    function toggleDrawer(open) {
        refs.navDrawer?.classList.toggle("is-open", open);
        refs.drawerBackdrop?.classList.toggle("is-open", open);
        refs.hamburgerBtn?.setAttribute("aria-expanded", String(open));
        document.body.classList.toggle("drawer-open", open);
    }

    function toggleProfile(open) {
        if (!refs.profileDropdown) return;
        refs.profileDropdown.hidden = !open;
        refs.profileBtn?.setAttribute("aria-expanded", String(open));
    }

    // ---------- Data Queries ----------
    function getTopic(id) {
        return state.topics.find((t) => t.id === id) || state.topics[0] || null;
    }

    function getPriorityTopic() {
        const unattempted = state.topics.find((t) => !hasTopicAttempt(t));
        if (unattempted) return unattempted;
        const unmastered = state.topics.filter((t) => t.score < 80);
        const pool = unmastered.length > 0 ? unmastered : state.topics;
        return [...pool].sort((a, b) => a.score - b.score)[0] || null;
    }

    function getAttemptedAverage() {
        const attempted = state.topics.filter(hasTopicAttempt);
        if (attempted.length === 0) return null;
        const sum = attempted.reduce((acc, t) => acc + t.score, 0);
        return Math.round(sum / attempted.length);
    }

    // ---------- Render Sections ----------
    function renderHeroAndAlert() {
        const avg = getAttemptedAverage();
        const attemptedCount = state.topics.filter(hasTopicAttempt).length;
        const masteredCount = state.topics.filter((t) => hasTopicAttempt(t) && t.score >= 80).length;

        setElText(refs.readinessScoreValue, avg === null ? "—" : `${avg}%`);
        if (refs.readinessStatusBadge) {
            refs.readinessStatusBadge.classList.remove("is-warning", "is-danger");
            if (avg === null) {
                refs.readinessStatusBadge.textContent = "No Attempts Yet";
                refs.readinessStatusBadge.classList.add("is-warning");
            } else if (avg >= 80) {
                refs.readinessStatusBadge.textContent = "Recovery On Track";
            } else if (avg >= 60) {
                refs.readinessStatusBadge.textContent = "Making Progress";
                refs.readinessStatusBadge.classList.add("is-warning");
            } else {
                refs.readinessStatusBadge.textContent = "Needs Focus";
                refs.readinessStatusBadge.classList.add("is-danger");
            }
        }

        if (!refs.recoveryAlertStrip) return;
        refs.recoveryAlertStrip.classList.remove("is-info", "is-danger");

        const priority = getPriorityTopic();
        if (!priority) return;

        if (attemptedCount === 0) {
            refs.recoveryAlertStrip.classList.add("is-info");
            setElText(refs.recoveryAlertBadge, "Ready");
            setElText(refs.recoveryAlertText, "No quiz attempts recorded yet. Start with any topic below to calculate your real score and upload it to Teacher.");
            setElText(refs.recoveryAlertLink, "Open 4-Step Path →");
            refs.recoveryAlertLink?.setAttribute("href", "#recoveryPathSection");
        } else if (masteredCount === state.topics.length) {
            refs.recoveryAlertStrip.classList.add("is-info");
            setElText(refs.recoveryAlertBadge, "All Clear");
            setElText(refs.recoveryAlertText, `Every topic is at 80% or higher (Average: ${avg}%). Keep practicing anytime!`);
            setElText(refs.recoveryAlertLink, "Review Practice →");
            refs.recoveryAlertLink?.setAttribute("href", "#practiceSection");
        } else if (hasTopicAttempt(priority) && priority.score < 40) {
            refs.recoveryAlertStrip.classList.add("is-danger");
            setElText(refs.recoveryAlertBadge, "Top Priority");
            setElText(refs.recoveryAlertText, `${priority.title} (${priority.subject}) is currently your lowest score at ${priority.score}%. Follow the 4-step path to reach 80%+.`);
            setElText(refs.recoveryAlertLink, "Open 4-Step Path →");
            refs.recoveryAlertLink?.setAttribute("href", "#recoveryPathSection");
        } else {
            setElText(refs.recoveryAlertBadge, "Next Focus");
            setElText(
                refs.recoveryAlertText,
                hasTopicAttempt(priority)
                    ? `${priority.title} (${priority.subject}) is currently at ${priority.score}%. Take Set B (Retest) to reach 80%+.`
                    : `${priority.title} (${priority.subject}) has not been attempted yet. Open the 4-step path or take Quick Retest.`
            );
            setElText(refs.recoveryAlertLink, "Open 4-Step Path →");
            refs.recoveryAlertLink?.setAttribute("href", "#recoveryPathSection");
        }
    }

    function renderWeakTopics() {
        if (!refs.weakTopicsGrid) return;

        setElText(refs.weakTopicsMeta, `${state.topics.length} topic${state.topics.length === 1 ? "" : "s"} tracked`);

        if (state.topics.length === 0) {
            refs.weakTopicsGrid.innerHTML = "";
            if (refs.weakTopicsEmpty) refs.weakTopicsEmpty.hidden = false;
            return;
        }

        if (refs.weakTopicsEmpty) refs.weakTopicsEmpty.hidden = true;
        refs.weakTopicsGrid.innerHTML = state.topics.map((topic) => {
            const attempted = hasTopicAttempt(topic);
            const sev = getSeverityInfo(attempted ? topic.score : null);
            const isSelected = topic.id === state.selectedTopicId;
            const doneSteps = topic.stepsDone.filter(Boolean).length;
            const scoreLabel = attempted ? `${topic.score}%` : "—";
            const barWidth = attempted ? Math.min(100, topic.score) : 0;
            const teacherTag = topic.assignedByTeacher
                ? `<span class="section-meta" style="color:#1d4ed8;font-weight:700;">Teacher Assigned</span>`
                : "";

            return `
                <article class="weak-topic-card ${sev.cardClass} ${isSelected ? "is-selected-topic" : ""}" data-topic-card="${escapeHtml(topic.id)}">
                    <div class="weak-topic-header">
                        <span class="topic-severity ${sev.badgeClass}">${escapeHtml(sev.label)}</span>
                        <span class="section-meta">${doneSteps}/4 steps • 3 quiz sets</span>
                    </div>
                    <h3>${escapeHtml(topic.title)}</h3>
                    <p class="weak-topic-subject">${escapeHtml(topic.subject)} ${teacherTag}</p>
                    <div class="topic-accuracy-row">
                        <span>${attempted ? `Latest: ${topic.lastScore}% (${topic.attempts} attempt${topic.attempts === 1 ? "" : "s"})` : "Not attempted yet"}</span>
                        <strong>${scoreLabel}</strong>
                    </div>
                    <div class="recovery-progress-bar" aria-label="Score ${attempted ? `${topic.score} percent` : "not attempted"}">
                        <div class="recovery-progress-fill" style="width: ${barWidth}%;"></div>
                    </div>
                    <div class="recovery-tip-box">${escapeHtml(topic.tip)}</div>
                    <div class="topic-card-actions">
                        <button type="button" class="section-outline-btn" data-action="select-topic" data-topic-id="${escapeHtml(topic.id)}">
                            ${isSelected ? "Viewing Path" : "Open 4-Step Path"}
                        </button>
                        <button type="button" class="practice-btn" data-action="open-quiz" data-mode="retest" data-topic-id="${escapeHtml(topic.id)}">
                            Quick Retest
                        </button>
                    </div>
                </article>
            `;
        }).join("");
    }

    function renderRecoveryPath() {
        const selected = getTopic(state.selectedTopicId);
        if (!selected || !refs.pathTopicSwitcher || !refs.pathTimeline) return;
        state.selectedTopicId = selected.id;

        const doneCount = selected.stepsDone.filter(Boolean).length;
        const scorePart = hasTopicAttempt(selected) ? `Best Score: ${selected.score}%` : "Not attempted yet";
        setElText(refs.pathTopicLabel, `Currently focusing on: ${selected.title} - ${selected.subject} (${scorePart})`);
        setElText(refs.pathProgressMeta, `${doneCount} / 4 steps done`);

        refs.pathTopicSwitcher.innerHTML = state.topics.map((topic) => {
            const active = topic.id === selected.id;
            const suffix = hasTopicAttempt(topic) ? ` (${topic.score}%)` : "";
            return `
                <button
                    type="button"
                    role="tab"
                    aria-selected="${active}"
                    class="filter-chip ${active ? "active" : ""}"
                    data-action="switch-path-topic"
                    data-topic-id="${escapeHtml(topic.id)}"
                >
                    ${escapeHtml(topic.title)}${escapeHtml(suffix)}
                </button>
            `;
        }).join("");

        refs.pathTimeline.innerHTML = STEP_DEFS.map((step) => {
            const isDone = Boolean(selected.stepsDone[step.index]);
            const prevDone = step.index === 0 || Boolean(selected.stepsDone[step.index - 1]);
            const isActive = !isDone && prevDone;

            let actionType = "open-study";
            let quizMode = "";
            if (step.index === 2) {
                actionType = "open-quiz";
                quizMode = "practice";
            } else if (step.index === 3) {
                actionType = "open-quiz";
                quizMode = "retest";
            }

            const btnClass = isDone ? "section-outline-btn" : (isActive ? "btn-primary" : "practice-btn");
            const statusLabel = isDone ? "Completed" : (isActive ? "Recommended Next" : "Available Anytime");

            return `
                <li class="path-step ${isDone ? "is-completed" : ""} ${isActive ? "is-active" : ""}">
                    <div class="path-step-left">
                        <span class="path-step-marker">${isDone ? "&#10003;" : step.index + 1}</span>
                        <div class="path-step-content">
                            <h3>${escapeHtml(step.title)}</h3>
                            <p>${escapeHtml(step.description)}</p>
                            <div class="path-step-meta">
                                <span>${escapeHtml(step.metaTag)}</span>
                                <span>&bull;</span>
                                <span>${escapeHtml(statusLabel)}</span>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        class="${btnClass}"
                        data-action="${actionType}"
                        data-topic-id="${escapeHtml(selected.id)}"
                        data-step-index="${step.index}"
                        ${quizMode ? `data-mode="${quizMode}"` : ""}
                    >
                        ${escapeHtml(isDone ? step.doneLabel : step.actionLabel)}
                    </button>
                </li>
            `;
        }).join("");
    }

    function renderPracticeSection() {
        if (!refs.practiceGrid || !refs.practiceTableBody) return;

        const filtered = state.topics.filter((topic) =>
            practiceFilter === "all" || topic.status === practiceFilter
        );

        if (filtered.length === 0) {
            refs.practiceGrid.innerHTML = "";
            refs.practiceTableBody.innerHTML = "";
            if (refs.practiceEmpty) refs.practiceEmpty.hidden = false;
            return;
        }

        if (refs.practiceEmpty) refs.practiceEmpty.hidden = true;

        refs.practiceGrid.innerHTML = filtered.map((topic) => {
            const isDone = topic.status === "Completed";
            const attempted = hasTopicAttempt(topic);
            const setACount = topic.questions.length;
            const setBCount = topic.retestQuestions.length;
            const diffClass = getDifficultyClass(topic.difficulty);
            const statusClass = getStatusBadgeClass(topic.status);

            return `
                <article class="practice-card ${isDone ? "is-completed" : ""}">
                    <div class="weak-topic-header">
                        <span class="difficulty-pill ${diffClass}">${escapeHtml(topic.difficulty)}</span>
                        <span class="${statusClass}">${escapeHtml(topic.status)}</span>
                    </div>
                    <h3>${escapeHtml(topic.title)}</h3>
                    <p>${escapeHtml(topic.activity)}</p>
                    <div class="practice-meta">
                        <span>${escapeHtml(topic.subject)}</span>
                        <span>~${topic.estMinutes} min &bull; ${attempted ? `Best: ${topic.score}%` : "No attempts yet"}</span>
                    </div>
                    <div class="practice-action-row">
                        <button
                            type="button"
                            class="practice-btn"
                            data-action="open-quiz"
                            data-mode="practice"
                            data-topic-id="${escapeHtml(topic.id)}"
                        >
                            ${isDone ? "Practice (Set A)" : (topic.status === "In Progress" ? "Continue (Set A)" : "Start Practice")}
                        </button>
                        <button
                            type="button"
                            class="section-outline-btn"
                            data-action="open-quiz"
                            data-mode="retest"
                            data-topic-id="${escapeHtml(topic.id)}"
                        >
                            Retest (Set B)
                        </button>
                        <button
                            type="button"
                            class="section-outline-btn"
                            data-action="open-quiz"
                            data-mode="mixed"
                            data-topic-id="${escapeHtml(topic.id)}"
                        >
                            Mixed (${setACount + setBCount} Qs)
                        </button>
                    </div>
                </article>
            `;
        }).join("");

        refs.practiceTableBody.innerHTML = filtered.map((topic) => {
            const statusClass = getStatusBadgeClass(topic.status);
            const bestCell = hasTopicAttempt(topic) ? `${topic.score}%` : "—";
            return `
                <tr>
                    <td class="subject-cell">${escapeHtml(topic.subject)}</td>
                    <td><strong>${escapeHtml(topic.title)}</strong></td>
                    <td>${escapeHtml(topic.activity)}</td>
                    <td class="date-cell">${bestCell}</td>
                    <td><span class="${statusClass}">${escapeHtml(topic.status)}</span></td>
                    <td style="white-space:nowrap;">
                        <button
                            type="button"
                            class="material-action"
                            data-action="open-quiz"
                            data-mode="practice"
                            data-topic-id="${escapeHtml(topic.id)}"
                        >
                            Set A
                        </button>
                        <button
                            type="button"
                            class="material-action"
                            data-action="open-quiz"
                            data-mode="retest"
                            data-topic-id="${escapeHtml(topic.id)}"
                            style="margin-left:6px;"
                        >
                            Set B
                        </button>
                    </td>
                </tr>
            `;
        }).join("");
    }

    function renderAll() {
        renderHeroAndAlert();
        renderWeakTopics();
        renderRecoveryPath();
        renderPracticeSection();
    }

    // ---------- Modals ----------
    function setModalOpen(modalEl, isOpen) {
        if (!modalEl) return;
        modalEl.hidden = !isOpen;
        const anyOpen = Boolean((refs.studyModal && !refs.studyModal.hidden) || (refs.quizModal && !refs.quizModal.hidden));
        document.body.classList.toggle("modal-open", anyOpen);
    }

    function openStudyModal(topicId, stepIndex) {
        const topic = getTopic(topicId);
        if (!topic || !refs.studyModal) return;

        const step = Number(stepIndex) === 1 ? 1 : 0;
        activeStudyContext = { topicId: topic.id, stepIndex: step };

        const scoreText = hasTopicAttempt(topic) ? `Best Score: ${topic.score}%` : "Not attempted yet";
        setElText(refs.studyModalEyebrow, step === 0 ? "Step 1: Revise Basics" : "Step 2: Learn Key Rules");
        setElText(refs.studyModalTitle, topic.title);
        setElText(refs.studyModalSubtitle, `${topic.subject} • ${scoreText}`);

        const points = step === 0 ? topic.revisePoints : topic.learnNotes;
        if (refs.studyModalBody) {
            refs.studyModalBody.innerHTML = `
                <p><strong>Key takeaways to lock in:</strong></p>
                <ul class="study-notes-list">
                    ${points.map((pt) => `<li>${escapeHtml(pt)}</li>`).join("")}
                </ul>
            `;
        }

        setElText(refs.studyModalCompleteBtn, topic.stepsDone[step] ? "Completed (Close)" : "Mark Step Complete");
        setModalOpen(refs.studyModal, true);
    }

    function closeStudyModal() {
        setModalOpen(refs.studyModal, false);
        activeStudyContext = null;
    }

    function openQuizModal(topicId, mode = "practice") {
        const topic = getTopic(topicId);
        if (!topic || !refs.quizModal || !refs.quizQuestionsContainer) return;

        const validMode = ["practice", "retest", "mixed"].includes(mode) ? mode : "practice";
        const questions = prepareQuizQuestions(topic, validMode);
        if (!questions.length) {
            showToast("No quiz questions found for this topic.", true);
            return;
        }

        activeQuizContext = { topicId: topic.id, mode: validMode, questions };

        const eyebrowMap = {
            practice: "Step 3: Practice Quiz (Set A)",
            retest: "Step 4: Retest Quiz (Set B)",
            mixed: "Full Challenge: Mixed Quiz"
        };
        const titleTagMap = {
            practice: "Practice — Set A",
            retest: "Retest — Set B",
            mixed: "Mixed Quiz"
        };

        const bestText = hasTopicAttempt(topic) ? `Previous Best: ${topic.score}%` : "First attempt";
        setElText(refs.quizModalEyebrow, eyebrowMap[validMode]);
        setElText(refs.quizModalTitle, `${topic.title} (${titleTagMap[validMode]})`);
        setElText(refs.quizModalMeta, `${topic.subject} • ${bestText} • Answer all ${questions.length} questions (options shuffled).`);

        if (refs.quizSetSwitcher) {
            const setACount = topic.questions.length;
            const setBCount = topic.retestQuestions.length;
            const modes = [
                { key: "practice", label: `Practice Set A (${setACount} Qs)` },
                { key: "retest", label: `Retest Set B (${setBCount} Qs)` },
                { key: "mixed", label: `Mixed Quiz (${setACount + setBCount} Qs)` }
            ];
            refs.quizSetSwitcher.innerHTML = modes.map((m) => `
                <button
                    type="button"
                    class="filter-chip ${validMode === m.key ? "active" : ""}"
                    data-quiz-mode="${m.key}"
                >
                    ${escapeHtml(m.label)}
                </button>
            `).join("");
        }

        if (refs.quizResultBox) {
            refs.quizResultBox.hidden = true;
            refs.quizResultBox.innerHTML = "";
        }
        if (refs.quizRetryBtn) refs.quizRetryBtn.hidden = true;
        if (refs.quizSubmitBtn) refs.quizSubmitBtn.hidden = false;

        refs.quizQuestionsContainer.innerHTML = questions.map((q, qIdx) => `
            <fieldset class="quiz-question-card" data-q-index="${qIdx}">
                <legend>${qIdx + 1}. ${escapeHtml(q.prompt)}</legend>
                <div class="quiz-options-grid">
                    ${q.options.map((opt, optIdx) => `
                        <label class="quiz-option">
                            <input type="radio" name="q_${qIdx}" value="${optIdx}" required>
                            <span>${escapeHtml(opt)}</span>
                        </label>
                    `).join("")}
                </div>
                <p class="quiz-explanation" hidden></p>
            </fieldset>
        `).join("");

        setModalOpen(refs.quizModal, true);
    }

    function closeQuizModal() {
        setModalOpen(refs.quizModal, false);
        activeQuizContext = null;
    }

    function handleQuizSubmit(event) {
        event.preventDefault();
        if (!activeQuizContext) return;

        const topic = getTopic(activeQuizContext.topicId);
        const questions = activeQuizContext.questions || [];
        if (!topic || !questions.length || !refs.quizQuestionsContainer) return;

        const total = questions.length;
        let correctCount = 0;

        questions.forEach((q, qIdx) => {
            const selectedInput = refs.quizQuestionsContainer.querySelector(`input[name="q_${qIdx}"]:checked`);
            const card = refs.quizQuestionsContainer.querySelector(`[data-q-index="${qIdx}"]`);
            const explanationEl = card?.querySelector(".quiz-explanation");
            const chosen = selectedInput ? Number(selectedInput.value) : -1;

            card?.querySelectorAll(".quiz-option").forEach((labelEl, idx) => {
                labelEl.classList.remove("is-correct", "is-wrong");
                const radio = labelEl.querySelector("input");
                if (radio) radio.disabled = true;
                if (idx === q.correct) labelEl.classList.add("is-correct");
                else if (idx === chosen && chosen !== q.correct) labelEl.classList.add("is-wrong");
            });

            if (chosen === q.correct) correctCount += 1;
            if (explanationEl) {
                explanationEl.textContent = q.explanation || "";
                explanationEl.hidden = false;
            }
        });

        const newScore = total > 0 ? Math.round((correctCount / total) * 100) : 0;
        const hadPrev = hasTopicAttempt(topic);
        const prevBest = hadPrev ? topic.score : null;
        const mode = activeQuizContext.mode;
        const isRetestOrMixed = mode === "retest" || mode === "mixed";
        const modeLabel = mode === "mixed" ? "Mixed" : (mode === "retest" ? "Retest (Set B)" : "Practice (Set A)");
        const nowIso = new Date().toISOString();

        state.questionsSolved += total;
        topic.lastScore = newScore;
        topic.lastCorrect = correctCount;
        topic.lastTotal = total;
        topic.previousScore = prevBest;
        topic.score = prevBest === null ? newScore : Math.max(prevBest, newScore);
        topic.attempts = (Number(topic.attempts) || 0) + 1;
        topic.updatedAt = nowIso;

        if (isRetestOrMixed) {
            topic.stepsDone[3] = true;
            if (newScore >= 80) {
                topic.status = "Completed";
                topic.stepsDone[2] = true;
            } else if (topic.status === "Pending") {
                topic.status = "In Progress";
            }
        } else {
            if (newScore >= 60) {
                topic.status = "Completed";
                topic.stepsDone[2] = true;
            } else if (topic.status === "Pending") {
                topic.status = "In Progress";
            }
        }

        state.history.unshift({
            topicId: topic.id,
            topicName: topic.title,
            subject: topic.subject,
            modeLabel,
            correct: correctCount,
            total,
            pct: newScore,
            submittedAt: nowIso
        });
        if (state.history.length > 50) state.history = state.history.slice(0, 50);

        saveState(true, "student");
        renderAll();

        const nextMode = mode === "practice" ? "retest" : (mode === "retest" ? "mixed" : "practice");
        const nextLabel = mode === "practice" ? "Take Retest (Set B) →" : (mode === "retest" ? "Try Mixed Quiz (6 Qs) →" : "Back to Set A →");
        const summaryText = prevBest === null
            ? `First attempt recorded: ${newScore}% — synced to Teacher!`
            : `Previous Best: ${prevBest}% • Change: ${newScore - prevBest >= 0 ? "+" : ""}${newScore - prevBest}% • Best: ${topic.score}%`;

        if (refs.quizResultBox) {
            refs.quizResultBox.classList.toggle("is-pass", newScore >= 67);
            refs.quizResultBox.innerHTML = `
                <strong>Score: ${correctCount}/${total} (${newScore}%)</strong>
                <p>${escapeHtml(summaryText)}</p>
                <button type="button" class="section-outline-btn" data-quiz-mode="${nextMode}" style="margin-top:8px;">${escapeHtml(nextLabel)}</button>
            `;
            refs.quizResultBox.hidden = false;
        }
        if (refs.quizSubmitBtn) refs.quizSubmitBtn.hidden = true;
        if (refs.quizRetryBtn) refs.quizRetryBtn.hidden = false;

        showToast(
            newScore >= 80
                ? `${topic.title} mastered at ${newScore}% — synced to Teacher!`
                : `Recorded ${newScore}% for ${topic.title} — synced to Teacher!`
        );
    }

    // ---------- Cross-Tab Live Sync ----------
    function reloadFromOtherTab() {
        const prevCount = state.topics.length;
        const prevUpdatedAt = state.updatedAt;
        state = loadState().state;
        syncFromKnowledgeGaps(false);
        renderAll();

        if (state.topics.length > prevCount) {
            showToast("New recovery topic pushed by Teacher!");
        } else if (state.updatedBy === "teacher" && state.updatedAt && state.updatedAt !== prevUpdatedAt) {
            showToast("Recovery topic updated by Teacher!");
        }
    }

    window.addEventListener("storage", (e) => {
        if (e.key === STORAGE_SHARED_RECOVERY) reloadFromOtherTab();
        else if (e.key === STORAGE_KNOWLEDGE_GAPS) {
            if (syncFromKnowledgeGaps(true)) renderAll();
        }
    });

    if (syncChannel) {
        syncChannel.onmessage = (e) => {
            const topic = e?.data?.topic;
            if (topic === "recovery") reloadFromOtherTab();
            else if (topic === "knowledge-gap") {
                if (syncFromKnowledgeGaps(true)) renderAll();
                else reloadFromOtherTab();
            }
        };
    }

    // ---------- Event Wiring ----------
    refs.hamburgerBtn?.addEventListener("click", () => {
        toggleDrawer(!refs.navDrawer?.classList.contains("is-open"));
    });
    refs.drawerCloseBtn?.addEventListener("click", () => toggleDrawer(false));
    refs.drawerBackdrop?.addEventListener("click", () => toggleDrawer(false));
    refs.drawerLogoutBtn?.addEventListener("click", () => {
        ["classioUser", "user", "classioCurrentUser", "currentUser"].forEach((k) => localStorage.removeItem(k));
        window.location.href = "../pages/login.html";
    });

    refs.profileBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleProfile(Boolean(refs.profileDropdown?.hidden));
    });
    document.addEventListener("click", (e) => {
        if (refs.profileDropdown && !refs.profileDropdown.hidden && !e.target.closest(".profile-container")) {
            toggleProfile(false);
        }
    });

    refs.heroStartBtn?.addEventListener("click", () => {
        const priority = getPriorityTopic();
        if (!priority) return;
        state.selectedTopicId = priority.id;
        saveState(false, state.updatedBy);
        renderAll();
        refs.pathSection?.scrollIntoView({ behavior: "smooth" });
    });

    refs.heroRetestBtn?.addEventListener("click", () => {
        const priority = getPriorityTopic();
        if (priority) openQuizModal(priority.id, "retest");
    });

    refs.practiceFilterGroup?.addEventListener("click", (e) => {
        const chip = e.target.closest(".filter-chip[data-practice-filter]");
        if (!chip) return;
        practiceFilter = chip.dataset.practiceFilter;
        refs.practiceFilterGroup.querySelectorAll(".filter-chip").forEach((btn) => {
            btn.classList.toggle("active", btn === chip);
        });
        renderPracticeSection();
    });

    document.addEventListener("click", (e) => {
        const modeBtn = e.target.closest("[data-quiz-mode]");
        if (modeBtn && activeQuizContext) {
            openQuizModal(activeQuizContext.topicId, modeBtn.dataset.quizMode);
            return;
        }

        const target = e.target.closest("[data-action]");
        if (!target) return;

        const { action, topicId, stepIndex, mode } = target.dataset;
        if (action === "select-topic") {
            state.selectedTopicId = topicId;
            saveState(false, state.updatedBy);
            renderAll();
            refs.pathSection?.scrollIntoView({ behavior: "smooth" });
        } else if (action === "switch-path-topic") {
            state.selectedTopicId = topicId;
            saveState(false, state.updatedBy);
            renderWeakTopics();
            renderRecoveryPath();
        } else if (action === "open-study") {
            openStudyModal(topicId, stepIndex);
        } else if (action === "open-quiz") {
            openQuizModal(topicId, mode || "practice");
        }
    });

    // Study Modal Listeners
    refs.studyModalClose?.addEventListener("click", closeStudyModal);
    refs.studyModalCancel?.addEventListener("click", closeStudyModal);
    refs.studyModal?.addEventListener("click", (e) => {
        if (e.target === refs.studyModal) closeStudyModal();
    });
    refs.studyModalCompleteBtn?.addEventListener("click", () => {
        if (!activeStudyContext) return;
        const topic = getTopic(activeStudyContext.topicId);
        if (!topic) return;
        const stepIdx = activeStudyContext.stepIndex;
        const alreadyDone = topic.stepsDone[stepIdx];
        topic.stepsDone[stepIdx] = true;
        if (topic.status === "Pending") {
            topic.status = "In Progress";
        }
        topic.updatedAt = new Date().toISOString();
        saveState(true, "student");
        renderAll();
        closeStudyModal();
        if (!alreadyDone) {
            showToast(`Marked Step ${stepIdx + 1} complete for ${topic.title}.`);
        }
    });

    // Quiz Modal Listeners
    refs.quizModalClose?.addEventListener("click", closeQuizModal);
    refs.quizModalCancel?.addEventListener("click", closeQuizModal);
    refs.quizModal?.addEventListener("click", (e) => {
        if (e.target === refs.quizModal) closeQuizModal();
    });
    refs.quizModalForm?.addEventListener("submit", handleQuizSubmit);
    refs.quizRetryBtn?.addEventListener("click", () => {
        if (activeQuizContext) openQuizModal(activeQuizContext.topicId, activeQuizContext.mode);
    });

    // Keyboard Escape Closes Drawer, Profile & Modals
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (refs.quizModal && !refs.quizModal.hidden) closeQuizModal();
        else if (refs.studyModal && !refs.studyModal.hidden) closeStudyModal();
        else if (refs.navDrawer?.classList.contains("is-open")) toggleDrawer(false);
        else if (refs.profileDropdown && !refs.profileDropdown.hidden) toggleProfile(false);
    });

    loadProfileDisplay();
    const syncedTeacher = syncFromKnowledgeGaps(false);
    if (migrated && !syncedTeacher) {
        saveState(false, "student");
    }
    renderAll();
});