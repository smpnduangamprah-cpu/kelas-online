(() => {
    const auth = firebase.auth();
    const db = firebase.firestore();
    const internalEmailDomain = 'smpn2-ngamprah.firebaseapp.com';
    const pageName = window.location.pathname.split('/').pop();
    let resolveReady;
    const ready = new Promise(resolve => {
        resolveReady = resolve;
    });

    function emailForUsername(role, username) {
        const normalized = String(username || '').trim().toLowerCase();
        if (!/^[a-z0-9._-]+$/.test(normalized)) {
            throw new Error('Username hanya boleh berisi huruf, angka, titik, garis bawah, dan tanda hubung.');
        }
        return `${role}-${normalized}@${internalEmailDomain}`;
    }

    async function getProfile(uid) {
        const snapshot = await db.collection('portalUsers').doc(uid).get();
        return snapshot.exists ? { uid, ...snapshot.data() } : null;
    }

    async function teacherClasses(profile, students) {
        if (!profile.nip) throw new Error('NIP guru tidak ditemukan. Hubungi admin.');
        const teacher = await db.collection('teachers').doc(String(profile.nip)).get();
        if (!teacher.exists) throw new Error('Data guru tidak ditemukan. Hubungi admin.');
        const assigned = [...new Set(String(teacher.data().kelas || '').split(/[,;\n]+/)
            .map(value => value.trim()).filter(Boolean))];
        if (!assigned.length) throw new Error('Kelas guru belum diisi. Hubungi admin.');
        const normalize = value => value.replace(/\s+/g, '').toLocaleUpperCase('id');
        const keys = new Set(assigned.map(normalize));
        const classes = [...new Set(students.map(student => String(student.Kelas || '').trim())
            .filter(name => name && keys.has(normalize(name))))]
            .sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
        const studentKeys = new Set(classes.map(normalize));
        const unmatched = assigned.filter(name => !studentKeys.has(normalize(name)));
        return { classes, unmatched, teacher: teacher.data() };
    }

    async function findAccount(role, username) {
        const snapshot = await db.collection('portalUsers')
            .where('username', '==', String(username).trim().toLowerCase())
            .get();
        const account = snapshot.docs.find(doc => doc.data().role === role);
        return account ? { uid: account.id, ...account.data() } : null;
    }

    function loginDirectoryEntry(profile) {
        const identifier = String((profile.role === 'guru' ? profile.nip : profile.role === 'siswa' ? profile.nis : profile.username) || '').trim();
        const name = String(profile.name || '').trim();
        if (!['guru', 'siswa', 'ortu'].includes(profile.role) || !identifier || !name) {
            throw new Error('Profil belum memiliki peran, nama, dan identitas login yang valid.');
        }
        return { role: profile.role, name, identifier, searchKey: `${profile.role}:${name.toLowerCase()}` };
    }

    async function signIn(role, username, password) {
        const email = role === 'admin'
            ? String(username || '').trim().toLowerCase()
            : emailForUsername(role, username);
        const credential = await auth.signInWithEmailAndPassword(email, password);
        await finishSignIn(credential, role, username);
    }

    async function signInAdminWithGoogle() {
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const credential = await auth.signInWithPopup(provider);
        await finishSignIn(credential, 'admin', credential.user.email || '');
    }

    async function finishSignIn(credential, role, username) {
        const profile = await getProfile(credential.user.uid);

        if (!profile || profile.role !== role) {
            await auth.signOut();
            localStorage.removeItem('userRole');
            localStorage.removeItem('userName');
            localStorage.removeItem('userId');
            throw new Error(role === 'admin'
                ? 'Akun ini belum memiliki profil admin. Hubungi pengelola Firebase.'
                : 'Akun tidak memiliki akses untuk peran yang dipilih.');
        }

        localStorage.setItem('userRole', profile.role);
        localStorage.setItem('userName', profile.name || username);
        localStorage.setItem('userId', profile.nis || profile.nip || profile.username || credential.user.uid);
        localStorage.removeItem('userPasswords');

        if (role === 'siswa') {
            const now = new Date();
            const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            const attendanceId = `${date}_${profile.nis}`;
            try {
                await db.collection('attendance').doc(attendanceId).set({
                    date,
                    nis: String(profile.nis),
                    status: 'Hadir',
                    time: new Date().toISOString()
                }, { merge: true });
            } catch (error) {
                await auth.signOut();
                localStorage.removeItem('userRole');
                localStorage.removeItem('userName');
                localStorage.removeItem('userId');
                throw error;
            }
        }

        if (profile.mustChangePassword) {
            window.location.href = 'ganti-password.html';
            return;
        }

        if (role === 'ortu') {
            window.location.href = 'absensi.html';
        } else if (role === 'siswa') {
            window.location.href = 'tugas.html';
        } else {
            window.location.href = 'index.html';
        }
    }

    async function requireAdmin() {
        await ready;
        const user = auth.currentUser;
        if (!user) {
            window.location.href = 'login.html';
            return null;
        }
        const profile = await getProfile(user.uid);
        if (!profile || profile.role !== 'admin') {
            await auth.signOut();
            localStorage.removeItem('userRole');
            localStorage.removeItem('userName');
            localStorage.removeItem('userId');
            window.location.href = 'login.html';
            return null;
        }
        return profile;
    }

    async function requireUser(allowedRoles) {
        await ready;
        const user = auth.currentUser;
        if (!user) {
            window.location.href = 'login.html';
            return null;
        }
        const profile = await getProfile(user.uid);
        if (!profile || profile.mustChangePassword) {
            window.location.href = profile?.mustChangePassword ? 'ganti-password.html' : 'login.html';
            return null;
        }
        if (allowedRoles && !allowedRoles.includes(profile.role)) {
            window.location.href = profile.role === 'ortu' || profile.role === 'siswa'
                ? 'tugas.html'
                : 'index.html';
            return null;
        }
        localStorage.setItem('userRole', profile.role);
        localStorage.setItem('userName', profile.name || profile.username || '');
        localStorage.setItem('userId', profile.nis || profile.nip || profile.username || user.uid);
        return { ...profile, uid: user.uid };
    }

    async function logout() {
        await auth.signOut();
        localStorage.removeItem('userRole');
        localStorage.removeItem('userName');
        localStorage.removeItem('userId');
        window.location.href = 'login.html';
    }

    async function createAccount({ role, username, name, password, nis, nip, linkedNis }) {
        const adminProfile = await requireAdmin();
        if (!adminProfile) throw new Error('Sesi admin tidak ditemukan.');
        if (!['guru', 'siswa', 'ortu'].includes(role)) {
            throw new Error('Peran akun tidak valid.');
        }
        if (String(password || '').length < 6) {
            throw new Error('Sandi sementara minimal 6 karakter.');
        }

        const secondaryAppName = 'portal-account-provisioner';
        const secondaryApp = firebase.apps.find(app => app.name === secondaryAppName)
            || firebase.initializeApp(firebase.app().options, secondaryAppName);
        const secondaryAuth = secondaryApp.auth();
        const email = emailForUsername(role, username);
        let createdUser;

        try {
            const credential = await secondaryAuth.createUserWithEmailAndPassword(email, password);
            createdUser = credential.user;
            const profile = {
                role,
                username: String(username).trim().toLowerCase(),
                name: String(name).trim(),
                mustChangePassword: true,
                createdAt: new Date().toISOString()
            };
            if (role === 'siswa') profile.nis = String(nis || username).trim();
            if (role === 'guru') profile.nip = String(nip || username).trim();
            if (role === 'ortu') profile.linkedNis = [...new Set((linkedNis || []).map(String))];

            const batch = db.batch();
            batch.set(db.collection('portalUsers').doc(createdUser.uid), profile);
            batch.set(db.collection('loginDirectory').doc(createdUser.uid), loginDirectoryEntry(profile));
            await batch.commit();
            return { uid: createdUser.uid, ...profile };
        } catch (error) {
            if (createdUser) {
                try {
                    await createdUser.delete();
                } catch (cleanupError) {
                    console.error('Gagal menghapus akun Firebase yang belum selesai dibuat:', cleanupError);
                }
            }
            throw error;
        } finally {
            await secondaryAuth.signOut();
        }
    }

    async function changeTemporaryPassword(newPassword) {
        const user = auth.currentUser;
        if (!user) throw new Error('Sesi login tidak ditemukan.');
        if (String(newPassword || '').length < 6) {
            throw new Error('Sandi baru minimal 6 karakter.');
        }
        await user.updatePassword(newPassword);
        await db.collection('portalUsers').doc(user.uid).update({
            mustChangePassword: false
        });
        localStorage.removeItem('mustChangePassword');
        window.location.href = 'index.html';
    }

    window.portalAuth = {
        auth,
        db,
        ready,
        signIn,
        signInAdminWithGoogle,
        getProfile,
        teacherClasses,
        findAccount,
        loginDirectoryEntry,
        requireUser,
        requireAdmin,
        logout,
        createAccount,
        changeTemporaryPassword,
        emailForUsername
    };

    if (pageName !== 'login.html') {
        if (pageName !== 'ganti-password.html') document.documentElement.style.visibility = 'hidden';
        auth.onAuthStateChanged(async user => {
            if (!user) {
                resolveReady(null);
                window.location.href = 'login.html';
                return;
            }
            try {
                const profile = await getProfile(user.uid);
                if (!profile) {
                    await auth.signOut();
                    resolveReady(null);
                    window.location.href = 'login.html';
                    return;
                }
                if (profile.mustChangePassword && pageName !== 'ganti-password.html') {
                    resolveReady(profile);
                    window.location.href = 'ganti-password.html';
                    return;
                }
                if (!profile.mustChangePassword && pageName === 'ganti-password.html') {
                    resolveReady(profile);
                    window.location.href = 'index.html';
                    return;
                }

                const cachedRole = localStorage.getItem('userRole');
                localStorage.setItem('userRole', profile.role);
                localStorage.setItem('userName', profile.name || profile.username || '');
                localStorage.setItem('userId', profile.nis || profile.nip || profile.username || user.uid);
                resolveReady(profile);
                if (cachedRole && cachedRole !== profile.role) {
                    window.location.reload();
                    return;
                }
                if (pageName !== 'ganti-password.html') document.documentElement.style.visibility = '';
            } catch (error) {
                console.error('Gagal memuat profil pengguna:', error);
                resolveReady(null);
                window.location.href = 'login.html';
            }
        });
    } else {
        resolveReady(null);
    }
})();
