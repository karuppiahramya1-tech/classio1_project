document.addEventListener("DOMContentLoaded", function () {
    const USERS_KEY = "registeredUsers";
    const ACTIVE_USER_KEY = "classioUser";

    function saveActiveUser(user) {
        const sessionUser = {
            name: user.name,
            email: user.email,
            role: user.role
        };
        localStorage.setItem(ACTIVE_USER_KEY, JSON.stringify(sessionUser));
        localStorage.setItem("user", JSON.stringify(sessionUser));
    }

    function getActiveUser() {
        try {
            return JSON.parse(
                localStorage.getItem(ACTIVE_USER_KEY) ||
                localStorage.getItem("user") ||
                "null"
            );
        } catch (_) {
            return null;
        }
    }

    function logoutUser() {
        localStorage.removeItem(ACTIVE_USER_KEY);
        localStorage.removeItem("user");

        const inPagesFolder = window.location.pathname.toLowerCase().includes("/pages/");
        window.location.href = inPagesFolder ? "login.html" : "../pages/login.html";
    }

    // Expose lightweight helper for other page scripts (e.g., teacher.js)
    window.ClassIOAuth = {
        getActiveUser,
        logoutUser
    };

    // ==========================================
    // 1. REGISTRATION
    // ==========================================
    const registerForm = document.getElementById("registerForm");

    if (registerForm) {
        registerForm.addEventListener("submit", function (event) {
            event.preventDefault();

            const name = document.getElementById("name").value.trim();
            const email = document.getElementById("email").value.trim().toLowerCase();
            const password = document.getElementById("password").value;
            const confirmPassword = document.getElementById("confirmPassword").value;
            const role = document.querySelector('input[name="role"]:checked');

            const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (name === "" || email === "" || password === "" || confirmPassword === "" || !role) {
                alert("Please fill all the fields");
                return;
            }

            if (!emailPattern.test(email)) {
                alert("Please enter a valid email address");
                return;
            }

            if (password.length < 6) {
                alert("Password must contain at least 6 characters");
                return;
            }

            if (password !== confirmPassword) {
                alert("Passwords do not match");
                return;
            }

            const users = JSON.parse(localStorage.getItem(USERS_KEY)) || [];

            const existingUser = users.find(function (user) {
                return user.email.toLowerCase() === email;
            });

            if (existingUser) {
                alert("This email is already registered. Please login.");
                return;
            }

            const user = {
                name: name,
                email: email,
                password: password,
                role: role.value
            };

            users.push(user);
            localStorage.setItem(USERS_KEY, JSON.stringify(users));
            saveActiveUser(user);

            alert("Registration successful!");

            if (role.value.toLowerCase() === "student") {
                window.location.href = "student-dashboard.html";
            } else if (role.value.toLowerCase() === "teacher") {
                window.location.href = "teacher-dashboard.html";
            }
        });
    }

    // ==========================================
    // 2. LOGIN
    // ==========================================
    const loginForm = document.getElementById("loginForm");

    if (loginForm) {
        loginForm.addEventListener("submit", function (event) {
            event.preventDefault();

            const role = document.getElementById("role").value;
            const email = document.getElementById("email").value.trim().toLowerCase();
            const password = document.getElementById("password").value;

            const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

            if (role === "" || email === "" || password === "") {
                alert("Please fill all the fields");
                return;
            }

            if (!emailPattern.test(email)) {
                alert("Please enter a valid email address");
                return;
            }

            if (password.length < 6) {
                alert("Password must contain at least 6 characters");
                return;
            }

            const users = JSON.parse(localStorage.getItem(USERS_KEY)) || [];

            const registeredUser = users.find(function (user) {
                return (
                    user.email.toLowerCase() === email &&
                    user.password === password &&
                    user.role.toLowerCase() === role.toLowerCase()
                );
            });

            if (registeredUser) {
                saveActiveUser(registeredUser);
                alert("Login successful!");

                if (role.toLowerCase() === "student") {
                    window.location.href = "student-dashboard.html";
                } else if (role.toLowerCase() === "teacher") {
                    window.location.href = "teacher-dashboard.html";
                }
            } else {
                alert("Invalid email or password!");
            }
        });
    }

    // ==========================================
    // 3. LOGOUT
    // ==========================================
    document.addEventListener("click", function (event) {
        if (event.target.closest("#logoutBtn, .dropdown-logout-btn")) {
            logoutUser();
        }
    });
});