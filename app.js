import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, remove, get, onValue } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

// ضع إعدادات Firebase الخاصة بمشروعك هنا إذا لم تكن مهيأة مسبقاً
const firebaseConfig = {
  // apiKey: "...",
  // authDomain: "...",
  // databaseURL: "...",
  // projectId: "...",
  // storageBucket: "...",
  // messagingSenderId: "...",
  // appId: "..."
};

let db;
try {
  const app = initializeApp(firebaseConfig);
  db = getDatabase(app);
} catch {
  db = getDatabase();
}

function normalizeUsername(raw) {
  return (raw || "").trim().replace(/^@+/, "").toLowerCase();
}

async function addModeratorByUsername(rawUsername) {
  const username = normalizeUsername(rawUsername);
  const statusEl = document.getElementById("mod-status-msg");
  if (!username) {
    statusEl.textContent = "من فضلك أدخل يوزر صحيح أولاً.";
    return;
  }

  const userLookupSnap = await get(ref(db, `usernames/${username}`));
  const uid = userLookupSnap.exists() ? userLookupSnap.val() : null;

  await set(ref(db, `moderators/${username}`), {
    username,
    uid: uid || null,
    role: "moderator",
    updatedAt: Date.now()
  });

  if (uid) {
    await set(ref(db, `users/${uid}/role`), "moderator");
  }

  statusEl.textContent = `تمت إضافة @${username} كمشرف بنجاح.`;
}

async function removeModeratorByUsername(rawUsername) {
  const username = normalizeUsername(rawUsername);
  const statusEl = document.getElementById("mod-status-msg");
  if (!username) {
    statusEl.textContent = "من فضلك أدخل يوزر المشرف المراد إزالته.";
    return;
  }

  const modSnap = await get(ref(db, `moderators/${username}`));
  const uid = modSnap.exists() ? modSnap.val()?.uid : null;

  await remove(ref(db, `moderators/${username}`));

  if (uid) {
    await set(ref(db, `users/${uid}/role`), "user");
  }

  statusEl.textContent = `تمت إزالة صلاحية الإشراف عن @${username}.`;
}

const maintenanceBtn = document.getElementById("toggle-maintenance-btn");
const maintenanceOverlay = document.getElementById("maintenance-overlay");
const maintenanceRef = ref(db, "siteSettings/maintenanceMode");

let currentMaintenanceState = false;

maintenanceBtn?.addEventListener("click", async () => {
  await set(maintenanceRef, !currentMaintenanceState);
});

onValue(maintenanceRef, (snapshot) => {
  const isMaintenance = Boolean(snapshot.val());
  currentMaintenanceState = isMaintenance;

  if (maintenanceOverlay) {
    maintenanceOverlay.classList.toggle("show", isMaintenance);
  }

  if (maintenanceBtn) {
    maintenanceBtn.classList.toggle("active", isMaintenance);
    maintenanceBtn.textContent = isMaintenance
      ? "تشغيل الموقع (إنهاء الصيانة)"
      : "إيقاف الموقع للصيانة";
  }
});

document.getElementById("add-mod-btn")?.addEventListener("click", () => {
  const input = document.getElementById("mod-username-input");
  addModeratorByUsername(input.value);
  input.value = "";
});

document.getElementById("remove-mod-btn")?.addEventListener("click", () => {
  const input = document.getElementById("mod-username-input");
  removeModeratorByUsername(input.value);
  input.value = "";
});
