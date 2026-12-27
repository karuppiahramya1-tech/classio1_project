document.addEventListener('DOMContentLoaded', () => {
    // 1. Show / Hide Password Toggle (works for single or multiple password fields)
    document.querySelectorAll('.toggle-password-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const targetId = btn.dataset.target || 'password';
            const input = document.getElementById(targetId);
            if (!input) return;

            const isHidden = input.type === 'password';
            input.type = isHidden ? 'text' : 'password';
            btn.textContent = isHidden ? 'Hide' : 'Show';
            btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
        });
    });

    // 2. Shared Validation & Session Helpers
    function showFormError(form, message) {
        let errorBox = form.querySelector('.auth-error-msg');
        if (!errorBox) {
            errorBox = document.createElement('p');
            errorBox.className = 'auth-error-msg';
            errorBox.style.color = '#be123c';
            errorBox.style.background = '#fff1f2';
            errorBox.style.border = '1px solid #fecdd3';
            errorBox.style.padding = '10px 12px';
            errorBox.style.borderRadius = '9px';
            errorBox.style.fontSize = '0.88rem';
            errorBox.style.fontWeight = '600';
            errorBox.style.marginTop = '4px';
            form.insertBefore(errorBox, form.querySelector('button[type="submit"]'));
        }
        errorBox.textContent = message;
    }

    function clearFormError(form) {
        form.querySelector('.auth-error-msg')?.remove();
    }

    function formatNameFromEmail(email) {
        const prefix = email.split('@')[0] || 'User';
        return prefix
            .replace(/[._-]+/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase());
    }

    function saveUserSession(userSession) {
        localStorage.setItem('classioUser', JSON.stringify(userSession));
        localStorage.setItem('user', JSON.stringify(userSession));
    }

    function redirectByRole(role) {
        if (role === 'teacher') {
            window.location.href = 'teacher-dashboard.html';
        } else {
            window.location.href = 'student-dashboard.html';
        }
    }

    // 3. Login Form Handling
    const loginForm = document.getElementById('loginForm');

    loginForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        clearFormError(loginForm);

        const role = (document.getElementById('role')?.value || '').trim().toLowerCase();
        const email = (document.getElementById('email')?.value || '').trim();
        const password = (document.getElementById('password')?.value || '').trim();

        if (!role) {
            showFormError(loginForm, 'Please select whether you are logging in as a Student or Teacher.');
            document.getElementById('role')?.focus();
            return;
        }

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showFormError(loginForm, 'Please enter a valid email address.');
            document.getElementById('email')?.focus();
            return;
        }

        if (password.length < 4) {
            showFormError(loginForm, 'Please enter your password (minimum 4 characters).');
            document.getElementById('password')?.focus();
            return;
        }

        let savedUsers = [];
        try {
            savedUsers = JSON.parse(localStorage.getItem('classioRegisteredUsers') || '[]');
        } catch (_) {}

        const matchedUser = savedUsers.find((u) => u.email.toLowerCase() === email.toLowerCase());
        const displayName = matchedUser?.name || formatNameFromEmail(email);

        saveUserSession({
            name: displayName,
            email,
            role: role === 'teacher' ? 'Teacher' : 'Student'
        });

        redirectByRole(role);
    });

    // 4. Register Form Handling
    const registerForm = document.getElementById('registerForm');

    registerForm?.addEventListener('submit', (e) => {
        e.preventDefault();
        clearFormError(registerForm);

        const name = (document.getElementById('name')?.value || '').trim();
        const email = (document.getElementById('email')?.value || '').trim();
        const password = (document.getElementById('password')?.value || '').trim();
        const confirmPassword = (document.getElementById('confirmPassword')?.value || '').trim();
        const selectedRoleInput = registerForm.querySelector('input[name="role"]:checked');
        const role = (selectedRoleInput?.value || '').trim().toLowerCase();

        if (name.length < 2) {
            showFormError(registerForm, 'Please enter your full name.');
            document.getElementById('name')?.focus();
            return;
        }

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showFormError(registerForm, 'Please enter a valid email address.');
            document.getElementById('email')?.focus();
            return;
        }

        if (password.length < 6) {
            showFormError(registerForm, 'Password must be at least 6 characters long.');
            document.getElementById('password')?.focus();
            return;
        }

        if (password !== confirmPassword) {
            showFormError(registerForm, 'Passwords do not match. Please re-enter.');
            document.getElementById('confirmPassword')?.focus();
            return;
        }

        if (!role) {
            showFormError(registerForm, 'Please select whether you are registering as a Student or Teacher.');
            document.getElementById('student')?.focus();
            return;
        }

        const newUser = {
            name,
            email,
            role: role === 'teacher' ? 'Teacher' : 'Student'
        };

        try {
            const existing = JSON.parse(localStorage.getItem('classioRegisteredUsers') || '[]');
            const filtered = existing.filter((u) => u.email.toLowerCase() !== email.toLowerCase());
            filtered.push(newUser);
            localStorage.setItem('classioRegisteredUsers', JSON.stringify(filtered));
        } catch (_) {}

        saveUserSession(newUser);
        redirectByRole(role);
    });
});