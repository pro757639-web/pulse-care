import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";

// DOM references
const setupBanner = document.getElementById("setupBanner");
const authSection = document.getElementById("authSection");
const doctorDashboard = document.getElementById("doctorDashboard");
const patientDashboard = document.getElementById("patientDashboard");
const userControls = document.getElementById("userControls");
const userBadge = document.getElementById("userBadge");
const userEmail = document.getElementById("userEmail");
const logoutBtn = document.getElementById("logoutBtn");

const loginTabBtn = document.getElementById("loginTabBtn");
const registerTabBtn = document.getElementById("registerTabBtn");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const authMessage = document.getElementById("authMessage");
const doctorFields = document.getElementById("doctorFields");
const patientFields = document.getElementById("patientFields");

const kpiActiveAlerts = document.getElementById("kpiActiveAlerts");
const kpiTotalPatients = document.getElementById("kpiTotalPatients");
const kpiCriticalPatients = document.getElementById("kpiCriticalPatients");
const kpiResolvedAlerts = document.getElementById("kpiResolvedAlerts");
const doctorAlertsList = document.getElementById("doctorAlertsList");
const patientsTableBody = document.getElementById("patientsTableBody");
const searchInput = document.getElementById("searchInput");
const addPatientBtn = document.getElementById("addPatientBtn");
const soundToggle = document.getElementById("soundToggle");

const patientModal = document.getElementById("patientModal");
const modalTitle = document.getElementById("modalTitle");
const closeModalBtn = document.getElementById("closeModalBtn");
const patientForm = document.getElementById("patientForm");
const editPatientId = document.getElementById("editPatientId");

const alertSymptom = document.getElementById("alertSymptom");
const alertNote = document.getElementById("alertNote");
const callDoctorBtn = document.getElementById("callDoctorBtn");
const patientAlertFeedback = document.getElementById("patientAlertFeedback");
const patientProfileDetails = document.getElementById("patientProfileDetails");
const patientAlertsList = document.getElementById("patientAlertsList");

let currentUser = null;
let currentProfile = null;
let currentPatientRecord = null;
let allPatients = [];
let allAlerts = [];
let unsubPatients = null;
let unsubAlerts = null;
let seenActiveAlertIds = new Set();
let initialAlertsLoaded = false;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTime(ts) {
  if (!ts) return "Just now";
  const date = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  return date.toLocaleString();
}

function showAuthMessage(text, isSuccess = false) {
  authMessage.textContent = text;
  authMessage.classList.remove("hidden", "success");
  if (isSuccess) authMessage.classList.add("success");
}

function clearAuthMessage() {
  authMessage.classList.add("hidden");
  authMessage.textContent = "";
}

function playAlertChime() {
  if (!soundToggle || !soundToggle.checked) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [880, 660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const start = ctx.currentTime + idx * 0.16;
      osc.start(start);
      osc.stop(start + 0.13);
    });
  } catch {
    // Browser blocked autoplay until user interacts; safe to ignore.
  }
}

// Tab switching
loginTabBtn.addEventListener("click", () => {
  loginTabBtn.classList.add("active");
  registerTabBtn.classList.remove("active");
  loginForm.classList.remove("hidden");
  registerForm.classList.add("hidden");
  clearAuthMessage();
});

registerTabBtn.addEventListener("click", () => {
  registerTabBtn.classList.add("active");
  loginTabBtn.classList.remove("active");
  registerForm.classList.remove("hidden");
  loginForm.classList.add("hidden");
  clearAuthMessage();
});

document.querySelectorAll('input[name="regRole"]').forEach((radio) => {
  radio.addEventListener("change", (e) => {
    const isDoctor = e.target.value === "doctor";
    doctorFields.classList.toggle("hidden", !isDoctor);
    patientFields.classList.toggle("hidden", isDoctor);
  });
});

// Check Firebase setup
if (!isFirebaseConfigured()) {
  setupBanner.classList.remove("hidden");
  loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    showAuthMessage("Please paste your Firebase keys into public/firebase-config.js first.");
  });
  registerForm.addEventListener("submit", (e) => {
    e.preventDefault();
    showAuthMessage("Please paste your Firebase keys into public/firebase-config.js first.");
  });
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);

  function cleanupListeners() {
    if (unsubPatients) {
      unsubPatients();
      unsubPatients = null;
    }
    if (unsubAlerts) {
      unsubAlerts();
      unsubAlerts = null;
    }
    initialAlertsLoaded = false;
    seenActiveAlertIds.clear();
  }

  // Sign in
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAuthMessage();
    try {
      await signInWithEmailAndPassword(
        auth,
        document.getElementById("loginEmail").value.trim(),
        document.getElementById("loginPassword").value
      );
    } catch (err) {
      showAuthMessage(err.message || "Sign in failed.");
    }
  });

  // Register (Doctor or Patient)
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearAuthMessage();
    const role = document.querySelector('input[name="regRole"]:checked').value;
    const name = document.getElementById("regName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;

    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const uid = cred.user.uid;

      const userPayload = {
        uid,
        name,
        email,
        role,
        createdAt: serverTimestamp()
      };

      if (role === "doctor") {
        userPayload.specialty = document.getElementById("regSpecialty").value.trim() || "General";
        userPayload.license = document.getElementById("regLicense").value.trim() || "";
      }

      await setDoc(doc(db, "users", uid), userPayload);

      if (role === "patient") {
        await addDoc(collection(db, "patients"), {
          authUid: uid,
          name,
          email,
          age: Number(document.getElementById("regAge").value || 0),
          gender: document.getElementById("regGender").value,
          disease: document.getElementById("regDisease").value.trim() || "General Checkup",
          room: document.getElementById("regRoom").value.trim() || "Unassigned",
          bloodGroup: document.getElementById("regBloodGroup").value.trim() || "—",
          emergencyContact: document.getElementById("regEmergencyContact").value.trim() || "—",
          status: "Monitoring",
          vitals: "Pending check",
          notes: "",
          createdAt: serverTimestamp()
        });
      }
    } catch (err) {
      showAuthMessage(err.message || "Registration failed.");
    }
  });

  logoutBtn.addEventListener("click", async () => {
    await signOut(auth);
  });

  // Render Doctor Dashboard
  function renderPatientsTable() {
    const term = searchInput.value.trim().toLowerCase();
    const filtered = allPatients.filter((p) => {
      if (!term) return true;
      return [p.name, p.disease, p.room, p.bloodGroup, p.status]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });

    kpiTotalPatients.textContent = allPatients.length;
    kpiCriticalPatients.textContent = allPatients.filter((p) => p.status === "Critical").length;

    if (filtered.length === 0) {
      patientsTableBody.innerHTML =
        '<tr><td colspan="8" class="muted center">No matching patient records found.</td></tr>';
      return;
    }

    patientsTableBody.innerHTML = filtered
      .map(
        (p) => `
        <tr>
          <td><strong>${escapeHtml(p.name)}</strong></td>
          <td>${escapeHtml(p.age)} / ${escapeHtml(p.gender)}</td>
          <td>${escapeHtml(p.disease)}</td>
          <td>${escapeHtml(p.bloodGroup || "—")}</td>
          <td>${escapeHtml(p.room || "—")}</td>
          <td><span class="status-pill status-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
          <td>${escapeHtml(p.vitals || "—")}</td>
          <td>
            <div class="alert-actions">
              <button class="btn btn-outline btn-sm" data-edit="${escapeHtml(p.id)}">Edit</button>
              <button class="btn btn-danger btn-sm" data-delete="${escapeHtml(p.id)}">Remove</button>
            </div>
          </td>
        </tr>`
      )
      .join("");
  }

  function renderDoctorAlerts() {
    const activeCount = allAlerts.filter((a) => a.status === "active").length;
    const resolvedCount = allAlerts.filter((a) => a.status === "resolved").length;
    kpiActiveAlerts.textContent = activeCount;
    kpiResolvedAlerts.textContent = resolvedCount;

    if (allAlerts.length === 0) {
      doctorAlertsList.innerHTML = '<p class="muted">No emergency alerts yet.</p>';
      return;
    }

    doctorAlertsList.innerHTML = allAlerts
      .map(
        (a) => `
        <div class="alert-item ${escapeHtml(a.status)}">
          <div>
            <strong>${escapeHtml(a.patientName)} — ${escapeHtml(a.symptom)}</strong>
            <div class="alert-meta">
              Room: ${escapeHtml(a.room || "Unassigned")} ·
              ${escapeHtml(formatTime(a.createdAt))}
              ${a.note ? ` · Note: ${escapeHtml(a.note)}` : ""}
            </div>
          </div>
          <div class="alert-actions">
            <span class="status-pill status-${escapeHtml(a.status)}">${escapeHtml(a.status)}</span>
            ${
              a.status === "active"
                ? `<button class="btn btn-primary btn-sm" data-ack="${escapeHtml(a.id)}">Acknowledge</button>`
                : ""
            }
            ${
              a.status !== "resolved"
                ? `<button class="btn btn-success btn-sm" data-resolve="${escapeHtml(a.id)}">Resolve</button>`
                : ""
            }
          </div>
        </div>`
      )
      .join("");
  }

  searchInput.addEventListener("input", renderPatientsTable);

  addPatientBtn.addEventListener("click", () => {
    modalTitle.textContent = "Add Patient";
    editPatientId.value = "";
    patientForm.reset();
    document.getElementById("patStatus").value = "Stable";
    patientModal.classList.remove("hidden");
  });

  closeModalBtn.addEventListener("click", () => {
    patientModal.classList.add("hidden");
  });

  patientModal.addEventListener("click", (e) => {
    if (e.target === patientModal) patientModal.classList.add("hidden");
  });

  patientForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      name: document.getElementById("patName").value.trim(),
      age: Number(document.getElementById("patAge").value || 0),
      gender: document.getElementById("patGender").value,
      disease: document.getElementById("patDisease").value.trim(),
      bloodGroup: document.getElementById("patBloodGroup").value.trim() || "—",
      room: document.getElementById("patRoom").value.trim() || "Unassigned",
      status: document.getElementById("patStatus").value,
      vitals: document.getElementById("patVitals").value.trim() || "—",
      emergencyContact: document.getElementById("patEmergencyContact").value.trim() || "—",
      notes: document.getElementById("patNotes").value.trim()
    };

    try {
      if (editPatientId.value) {
        await updateDoc(doc(db, "patients", editPatientId.value), payload);
      } else {
        await addDoc(collection(db, "patients"), {
          ...payload,
          createdAt: serverTimestamp()
        });
      }
      patientModal.classList.add("hidden");
    } catch (err) {
      alert("Could not save patient: " + err.message);
    }
  });

  patientsTableBody.addEventListener("click", async (e) => {
    const editId = e.target.getAttribute("data-edit");
    const deleteId = e.target.getAttribute("data-delete");

    if (editId) {
      const p = allPatients.find((item) => item.id === editId);
      if (!p) return;
      modalTitle.textContent = "Edit Patient";
      editPatientId.value = p.id;
      document.getElementById("patName").value = p.name || "";
      document.getElementById("patAge").value = p.age ?? "";
      document.getElementById("patGender").value = p.gender || "Female";
      document.getElementById("patDisease").value = p.disease || "";
      document.getElementById("patBloodGroup").value = p.bloodGroup || "";
      document.getElementById("patRoom").value = p.room || "";
      document.getElementById("patStatus").value = p.status || "Stable";
      document.getElementById("patVitals").value = p.vitals || "";
      document.getElementById("patEmergencyContact").value = p.emergencyContact || "";
      document.getElementById("patNotes").value = p.notes || "";
      patientModal.classList.remove("hidden");
    }

    if (deleteId) {
      if (!confirm("Remove this patient record?")) return;
      try {
        await deleteDoc(doc(db, "patients", deleteId));
      } catch (err) {
        alert("Could not remove patient: " + err.message);
      }
    }
  });

  doctorAlertsList.addEventListener("click", async (e) => {
    const ackId = e.target.getAttribute("data-ack");
    const resolveId = e.target.getAttribute("data-resolve");
    try {
      if (ackId) {
        await updateDoc(doc(db, "alerts", ackId), {
          status: "acknowledged",
          acknowledgedBy: currentProfile?.name || currentUser.email,
          acknowledgedAt: serverTimestamp()
        });
      }
      if (resolveId) {
        await updateDoc(doc(db, "alerts", resolveId), {
          status: "resolved",
          resolvedBy: currentProfile?.name || currentUser.email,
          resolvedAt: serverTimestamp()
        });
      }
    } catch (err) {
      alert("Could not update alert: " + err.message);
    }
  });

  // Render Patient Dashboard
  function renderPatientProfile() {
    if (!currentPatientRecord) {
      patientProfileDetails.innerHTML =
        `<div class="profile-item"><span>Name</span><strong>${escapeHtml(currentProfile?.name || currentUser.email)}</strong></div>` +
        `<div class="profile-item"><span>Status</span><strong>Awaiting doctor record</strong></div>`;
      return;
    }

    const p = currentPatientRecord;
    patientProfileDetails.innerHTML = `
      <div class="profile-item"><span>Name</span><strong>${escapeHtml(p.name)}</strong></div>
      <div class="profile-item"><span>Age / Gender</span><strong>${escapeHtml(p.age)} / ${escapeHtml(p.gender)}</strong></div>
      <div class="profile-item"><span>Disease / Diagnosis</span><strong>${escapeHtml(p.disease)}</strong></div>
      <div class="profile-item"><span>Blood Group</span><strong>${escapeHtml(p.bloodGroup || "—")}</strong></div>
      <div class="profile-item"><span>Room / Bed</span><strong>${escapeHtml(p.room || "Unassigned")}</strong></div>
      <div class="profile-item"><span>Status</span><strong>${escapeHtml(p.status || "Monitoring")}</strong></div>
      <div class="profile-item"><span>Vitals</span><strong>${escapeHtml(p.vitals || "Pending check")}</strong></div>
      <div class="profile-item"><span>Emergency Contact</span><strong>${escapeHtml(p.emergencyContact || "—")}</strong></div>
    `;
  }

  function renderPatientAlerts(alerts) {
    if (alerts.length === 0) {
      patientAlertsList.innerHTML = '<p class="muted">You have not sent any emergency alerts.</p>';
      return;
    }
    patientAlertsList.innerHTML = alerts
      .map(
        (a) => `
        <div class="alert-item ${escapeHtml(a.status)}">
          <div>
            <strong>${escapeHtml(a.symptom)}</strong>
            <div class="alert-meta">
              ${escapeHtml(formatTime(a.createdAt))}
              ${a.note ? ` · ${escapeHtml(a.note)}` : ""}
            </div>
          </div>
          <span class="status-pill status-${escapeHtml(a.status)}">${escapeHtml(a.status)}</span>
        </div>`
      )
      .join("");
  }

  callDoctorBtn.addEventListener("click", async () => {
    if (!currentUser) return;
    callDoctorBtn.disabled = true;
    patientAlertFeedback.textContent = "Sending alert...";
    try {
      await addDoc(collection(db, "alerts"), {
        patientUid: currentUser.uid,
        patientName: currentPatientRecord?.name || currentProfile?.name || currentUser.email,
        room: currentPatientRecord?.room || "Unassigned",
        symptom: alertSymptom.value,
        note: alertNote.value.trim(),
        status: "active",
        createdAt: serverTimestamp()
      });
      alertNote.value = "";
      patientAlertFeedback.textContent = "Emergency alert sent to the doctor's live dashboard.";
    } catch (err) {
      patientAlertFeedback.textContent = "Error: " + err.message;
    } finally {
      callDoctorBtn.disabled = false;
    }
  });

  // Auth state listener
  onAuthStateChanged(auth, async (user) => {
    cleanupListeners();
    currentUser = user;
    currentProfile = null;
    currentPatientRecord = null;

    if (!user) {
      authSection.classList.remove("hidden");
      doctorDashboard.classList.add("hidden");
      patientDashboard.classList.add("hidden");
      userControls.classList.add("hidden");
      return;
    }

    const userSnap = await getDoc(doc(db, "users", user.uid));
    currentProfile = userSnap.exists() ? userSnap.data() : { name: user.email, role: "patient" };

    authSection.classList.add("hidden");
    userControls.classList.remove("hidden");
    userEmail.textContent = user.email;
    userBadge.textContent = currentProfile.role;
    userBadge.classList.toggle("patient", currentProfile.role === "patient");

    if (currentProfile.role === "doctor") {
      doctorDashboard.classList.remove("hidden");
      patientDashboard.classList.add("hidden");

      const pQuery = query(collection(db, "patients"), orderBy("createdAt", "desc"));
      unsubPatients = onSnapshot(pQuery, (snap) => {
        allPatients = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        renderPatientsTable();
      });

      const aQuery = query(collection(db, "alerts"), orderBy("createdAt", "desc"));
      unsubAlerts = onSnapshot(aQuery, (snap) => {
        allAlerts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        let hasNewActive = false;
        allAlerts.forEach((a) => {
          if (a.status === "active" && !seenActiveAlertIds.has(a.id)) {
            seenActiveAlertIds.add(a.id);
            if (initialAlertsLoaded) hasNewActive = true;
          }
        });
        initialAlertsLoaded = true;
        if (hasNewActive) playAlertChime();
        renderDoctorAlerts();
      });
    } else {
      doctorDashboard.classList.add("hidden");
      patientDashboard.classList.remove("hidden");
      renderPatientProfile();

      const pQuery = query(collection(db, "patients"), where("authUid", "==", user.uid));
      unsubPatients = onSnapshot(pQuery, (snap) => {
        currentPatientRecord = snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
        renderPatientProfile();
      });

      const aQuery = query(collection(db, "alerts"), where("patientUid", "==", user.uid));
      unsubAlerts = onSnapshot(aQuery, (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() || 0;
            const tb = b.createdAt?.toMillis?.() || 0;
            return tb - ta;
          });
        renderPatientAlerts(list);
      });
    }
  });
}
