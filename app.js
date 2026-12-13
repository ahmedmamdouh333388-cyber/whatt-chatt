import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getDatabase, ref, get, set, update, push, onValue, onChildAdded, onChildChanged, onChildRemoved, onDisconnect, runTransaction, remove, query, limitToLast } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
import { getStorage, ref as storageRef, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyCkR3_70VKgKIy4F4FRIhSfXm2eJ-KACm0",
  authDomain: "what-chatt.firebaseapp.com",
  databaseURL: "https://what-chatt-default-rtdb.firebaseio.com",
  projectId: "what-chatt",
  storageBucket: "what-chatt.firebasestorage.app",
  messagingSenderId: "530256948322",
  appId: "1:530256948322:web:6945d8c02a151b068a353b",
  measurementId: "G-33T2PW2ZL3"
};

const DEVELOPER_EMAIL = "ahmedmamdouh333388@gmail.com";
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const storage = getStorage(app);

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

const EMOJI_CATEGORIES = {
  "مشاعر": ["😀","😂","🤣","😍","🥰","😘","😎","🤩","🥳","😢","😭","😡","🤯","🥺","😴","🤔","🙄","😏","🤐","🤗","🫡","😇","😈","🤡"],
  "أيدي وقلوب": ["👍","👎","👏","🙌","🤝","🙏","✌️","🤞","🫶","❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","🔥","⚡","✨","🌟","💯"],
  "شخصيات ورموز": ["👑","💎","🎮","🎧","🎤","📸","🚀","⚽","🏆","🎯","🌹","🌷","🍀","🌙","☀️","☕","🍕","🍔","🎂","🎁","🔔","💬","✅","❌"]
};

const QUICK_USERNAME_EMOJIS = ["👑","⚡","🔥","😎","🎮","💎","✨","❤️","🌙","🚀","🎧","🌸"];
const QUICK_REACTION_CHOICES = ["❤️", "🙂", "😭", "😂"];
const ALL_REACTION_STICKERS = [
  "❤️","🙂","😭","😂","🤣","😍","🥰","😘","😎","🤩","🥳","😡","🤯","🥺","😴","🤔","🙄","😏","🤐","🤗","🫡","😇","😈","🤡",
  "👍","👎","👏","🙌","🤝","🙏","✌️","🤞","🫶","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","🔥","⚡","✨","🌟","💯",
  "👑","💎","🎮","🎧","🎤","📸","🚀","⚽","🏆","🎯","🌹","🌷","🍀","🌙","☀️","☕","🍕","🍔","🎂","🎁","🔔","💬","✅","❌"
];

const $ = id => document.getElementById(id);

let me = null;
let profile = null;
let isDeveloper = false;
let selectedChat = null;
let activeChatId = null;

let friendsCache = {};
let groupsCache = {};
let groupsDataCache = {};
let requestCache = {};
let usersCache = {};
let presenceCache = {};
let verifiedMapCache = {};
let moderatorsMapCache = {};
let maintenanceUnsub = null;
let moderatorsUnsub = null;
let isMaintenanceActive = false;
let unreadCounts = {};
let notifiedMsgIds = new Set();
let appBootedAt = Date.now();
let draftGroupMembers = [];

let friendUnsub = null;
let groupsListUnsub = null;
let groupDetailUnsub = null;
let requestUnsub = null;
let presenceUnsub = null;
let verifiedUnsub = null;
let typingUnsub = null;
let chatListeners = [];
let incomingCallUnsub = null;
let activeCallListeners = [];

let pc = null;
let localStream = null;
let currentCall = null;
let pendingCall = null;
let handledCallSignals = new Set();

let mediaRecorder = null;
let audioChunks = [];
let recInterval = null;
let recSeconds = 0;
let isRecordingVoice = false;
let typingTimeout = null;
let lastActivityState = "";

let pendingDeleteMsg = null;
let pendingEditMsg = null;
let notificationsEnabled = localStorage.getItem("whatt_chatt_notify") !== "false";
let activeEmojiCategory = Object.keys(EMOJI_CATEGORIES)[0];


function isSafeMediaUrl(u) {
  if (!u || typeof u !== "string") return false;
  const t = u.trim();
  return t.startsWith("https://") || t.startsWith("http://") || t.startsWith("data:image/") || t.startsWith("data:audio/") || t.startsWith("data:video/");
}

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), 3000);
}

function show(id) { $(id).classList.remove("hidden"); }
function hide(id) { $(id).classList.add("hidden"); }
function directChatId(a, b) { return [a, b].sort().join("_"); }
function groupChatId(groupId) { return `group_${groupId}`; }
function usernameKey(s) { return s.trim().toLowerCase(); }
function isValidHandle(s) {
  const clean = s.trim();
  return clean.length >= 2 && clean.length <= 40;
}
function isSecure() { return location.protocol === "https:" || location.hostname === "localhost"; }

const MAX_RTDB_INLINE_CHARS = 45000; // ~33 KB max inline fallback to keep RTDB fast & tiny
const MAX_CHAT_FILE_BYTES = 5 * 1024 * 1024; // 5 MB max for Storage files
const MAX_VOICE_BYTES = 2 * 1024 * 1024; // 2 MB max for voice notes

function compressImageToBlob(file, maxSize = 860, quality = 0.76) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          blob => (blob ? resolve(blob) : reject(new Error("فشل ضغط الصورة"))),
          "image/jpeg",
          quality
        );
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file, maxSize = 180, quality = 0.65) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 1) * scale));
        const h = Math.max(1, Math.round((img.height || 1) * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadMediaToStorageFirst(path, fileOrBlob, { allowTinyAvatarFallback = false } = {}) {
  let uploadPayload = fileOrBlob;
  let contentType = fileOrBlob?.type || "application/octet-stream";

  if (fileOrBlob instanceof Blob && contentType.startsWith("image/") && contentType !== "image/gif") {
    try {
      const maxDim = allowTinyAvatarFallback ? 320 : 900;
      const qual = allowTinyAvatarFallback ? 0.78 : 0.75;
      uploadPayload = await compressImageToBlob(fileOrBlob, maxDim, qual);
      contentType = "image/jpeg";
    } catch {}
  }

  try {
    const r = storageRef(storage, path);
    await uploadBytes(r, uploadPayload, { contentType });
    return await getDownloadURL(r);
  } catch (storageErr) {
    if (allowTinyAvatarFallback && fileOrBlob instanceof Blob && fileOrBlob.type?.startsWith("image/")) {
      const tinyDataUrl = await compressImageToDataUrl(fileOrBlob, 160, 0.62);
      if (tinyDataUrl.length <= MAX_RTDB_INLINE_CHARS) {
        return tinyDataUrl;
      }
    }
    throw new Error("تعذر رفع الملف إلى Firebase Storage (تأكد من تفعيل Storage وقواعد الأمان): " + (storageErr.code || storageErr.message));
  }
}

function isUserVerified(uid, userObj = null) {
  if (!uid) return false;
  const verVal = verifiedMapCache?.[uid];
  if (verVal === false) return false;
  if (typeof verVal === "object" && verVal !== null && verVal.verified === false) return false;
  if (verVal === true || (typeof verVal === "object" && verVal?.verified)) return true;
  const email = userObj?.email || usersCache?.[uid]?.email || (me && uid === me.uid ? me.email : "");
  if (email && String(email).trim().toLowerCase() === DEVELOPER_EMAIL) {
    return verVal !== false;
  }
  return false;
}

function syncVerifiedBadges() {
  if (profile && me) {
    const mineVer = isUserVerified(me.uid, profile);
    $("myVerifiedBadge")?.classList.toggle("hidden", !mineVer);
  }
  if (selectedChat?.kind === "user") {
    const friendVer = isUserVerified(selectedChat.uid, selectedChat);
    $("chatVerifiedBadge")?.classList.toggle("hidden", !friendVer);
  } else {
    $("chatVerifiedBadge")?.classList.add("hidden");
  }
}

function playNotifyBeep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(820, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1120, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.09, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.23);
  } catch {}
}


function renderGroupAvatarElement(el, groupObj) {
  if (!el) return;
  const logo = groupObj?.photoURL || groupObj?.logoURL || "";
  if (logo) {
    el.className = el.className.replace("group-avatar", "").trim();
    if (!el.classList.contains("avatar")) el.classList.add("avatar");
    el.innerHTML = `<img src="${esc(logo)}" alt="لوجو المجموعة" referrerpolicy="no-referrer">`;
  } else {
    if (!el.classList.contains("group-avatar")) el.classList.add("group-avatar");
    el.textContent = "👥";
  }
}

function renderAvatarElement(el, userObj, fallbackChar = "W") {
  if (!el) return;
  const photo = userObj?.photoURL || "";
  if (photo) {
    el.innerHTML = `<img src="${esc(photo)}" alt="صورة الحساب" referrerpolicy="no-referrer">`;
  } else {
    el.innerHTML = `<img src="logo.jpg" alt="${esc(fallbackChar)}" class="default-brand-av">`;
  }
}

function cleanupAllListeners() {
  [friendUnsub, groupsListUnsub, groupDetailUnsub, requestUnsub, presenceUnsub, verifiedUnsub, moderatorsUnsub, maintenanceUnsub, typingUnsub, incomingCallUnsub, ...chatListeners, ...activeCallListeners].forEach(fn => {
    try { fn?.(); } catch {}
  });
  friendUnsub = groupsListUnsub = groupDetailUnsub = requestUnsub = presenceUnsub = verifiedUnsub = moderatorsUnsub = maintenanceUnsub = typingUnsub = incomingCallUnsub = null;
  chatListeners = [];
  activeCallListeners = [];
}

function cleanupChatListeners() {
  if (typingUnsub) { try { typingUnsub(); } catch {} typingUnsub = null; }
  if (groupDetailUnsub) { try { groupDetailUnsub(); } catch {} groupDetailUnsub = null; }
  chatListeners.forEach(fn => { try { fn?.(); } catch {} });
  chatListeners = [];
}

function mountQuickEmojiBars() {
  const targets = [$("initEmojiBar"), $("settingsEmojiBar")];
  targets.forEach(bar => {
    if (!bar) return;
    bar.innerHTML = "";
    QUICK_USERNAME_EMOJIS.forEach(em => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quick-em-btn modern-btn";
      btn.textContent = em;
      btn.onclick = () => {
        const input = bar.id === "initEmojiBar" ? $("usernameInput") : $("settingsUsernameInput");
        input.value = (input.value + em).slice(0, 40);
        input.focus();
      };
      bar.appendChild(btn);
    });
  });
}

function mountEmojiPicker() {
  const tabsEl = $("emojiCategoryTabs");
  const gridEl = $("emojiGrid");
  if (!tabsEl || !gridEl) return;

  tabsEl.innerHTML = "";
  Object.keys(EMOJI_CATEGORIES).forEach(cat => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "emoji-cat-tab" + (cat === activeEmojiCategory ? " active" : "");
    b.textContent = cat;
    b.onclick = () => {
      activeEmojiCategory = cat;
      mountEmojiPicker();
    };
    tabsEl.appendChild(b);
  });

  gridEl.innerHTML = "";
  (EMOJI_CATEGORIES[activeEmojiCategory] || []).forEach(emoji => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "emoji-item";
    item.textContent = emoji;
    item.onclick = () => {
      const inp = $("messageInput");
      inp.value = inp.value + emoji;
      inp.focus();
      autoResizeComposer();
      updateTypingActivity("typing");
    };
    gridEl.appendChild(item);
  });
}

$("emojiToggleBtn").onclick = () => {
  const panel = $("emojiPickerPanel");
  panel.classList.toggle("hidden");
  if (!panel.classList.contains("hidden")) mountEmojiPicker();
};

function autoResizeComposer() {
  const ta = $("messageInput");
  ta.style.height = "auto";
  ta.style.height = Math.min(ta.scrollHeight, 120) + "px";
}

$("googleLogin").addEventListener("click", async () => {
  $("loginError").textContent = "";
  try {
    $("loginError").textContent = "جاري تسجيل الدخول عبر Google...";
    await signInWithPopup(auth, provider);
    $("loginError").textContent = "";
  } catch (e) {
    $("loginError").textContent = "تعذر تسجيل الدخول: " + (e.code || e.message);
  }
});

$("signOutBtn").addEventListener("click", async () => {
  if (me) {
    await set(ref(db, `presence/${me.uid}`), { online: false, lastSeen: Date.now() }).catch(() => {});
  }
  signOut(auth);
});

onAuthStateChanged(auth, async user => {
  cleanupAllListeners();
  me = user;
  profile = null;
  selectedChat = null;
  activeChatId = null;
  unreadCounts = {};
  notifiedMsgIds.clear();
  handledCallSignals.clear();
  appBootedAt = Date.now();

  if (!user) {
    isDeveloper = false;
    show("loginView");
    hide("usernameView");
    hide("appView");
    return;
  }

  const email = (user.email || "").trim().toLowerCase();
  isDeveloper = email === DEVELOPER_EMAIL;

  try {
    const snap = await get(ref(db, `users/${user.uid}`));
    if (snap.exists() && snap.val().username) {
      profile = snap.val();
      await update(ref(db, `users/${user.uid}`), {
        email: user.email || profile.email || "",
        displayName: profile.displayName || user.displayName || profile.username,
        photoURL: profile.photoURL !== undefined ? profile.photoURL : (user.photoURL || "")
      }).catch(() => {});
      enterApp();
    } else {
      hide("loginView");
      hide("appView");
      show("usernameView");
    }
  } catch (e) {
    toast("تعذر تحميل بيانات الحساب.");
    hide("loginView");
    hide("appView");
    show("usernameView");
  }
});

$("saveUsername").addEventListener("click", async () => {
  const raw = $("usernameInput").value.trim();
  $("usernameError").textContent = "";

  if (!isValidHandle(raw)) {
    $("usernameError").textContent = "اليوزر لازم يكون من 2 إلى 40 حرفًا أو إيموجي.";
    return;
  }

  const key = usernameKey(raw);
  try {
    const usernameRef = ref(db, `usernames/${key}`);
    const result = await runTransaction(usernameRef, current => {
      if (current === null || current === me.uid) return me.uid;
      return undefined;
    });

    if (!result.committed) {
      $("usernameError").textContent = "اليوزر ده مستخدم بالفعل، جرّب شكل أو إيموجي مختلف.";
      return;
    }

    const data = {
      uid: me.uid,
      email: me.email || "",
      username: raw,
      usernameKey: key,
      displayName: me.displayName || raw,
      photoURL: me.photoURL || "",
      createdAt: Date.now()
    };

    await set(ref(db, `users/${me.uid}`), data);
    profile = data;
    enterApp();
  } catch (e) {
    $("usernameError").textContent = "فشل حفظ اليوزر: " + (e.code || e.message);
  }
});

function enterApp() {
  hide("loginView");
  hide("usernameView");
  show("appView");
  syncNotifyButtonUI();
  refreshMyProfileHeader();

  if (isDeveloper) {
    show("adminBadge");
    show("developerPanel");
  } else {
    hide("adminBadge");
    hide("developerPanel");
  }

  const presenceRef = ref(db, `presence/${me.uid}`);
  const hideOnlinePref = Boolean(profile?.hideOnline);
  set(presenceRef, { online: !hideOnlinePref, hidden: hideOnlinePref, lastSeen: Date.now(), username: profile.username }).catch(() => {});
  onDisconnect(presenceRef).set({ online: false, lastSeen: Date.now(), username: profile.username }).catch(() => {});

  listenMaintenanceMode();
  listenVerifiedUsers();
  listenModeratorsList();
  listenPresence();
  listenFriends();
  listenGroups();
  listenRequests();
  listenIncomingCalls();
}

function refreshMyProfileHeader() {
  if (!profile) return;
  $("myName").textContent = profile.displayName || profile.username;
  $("myHandle").textContent = "@" + profile.username;
  renderAvatarElement($("myAvatar"), profile, "W");
  syncVerifiedBadges();
}


let maintStateA = false;
let maintStateB = false;

function applyMaintenanceUI() {
  isMaintenanceActive = Boolean(maintStateA || maintStateB);
  const overlay = $("maintenanceOverlay");
  const btn = $("toggleMaintenanceBtn");
  if (btn) {
    btn.classList.toggle("is-active", isMaintenanceActive);
    btn.textContent = isMaintenanceActive
      ? "✅ تشغيل الموقع (إنهاء الصيانة)"
      : "🛠 إيقاف الموقع للصيانة";
  }
  if (overlay) {
    if (isMaintenanceActive && !isDeveloper) {
      overlay.classList.remove("hidden");
    } else {
      overlay.classList.add("hidden");
    }
  }
}

function listenMaintenanceMode() {
  if (maintenanceUnsub) { try { maintenanceUnsub(); } catch {} }
  const u1 = onValue(ref(db, "siteSettings/maintenanceMode"), snap => {
    maintStateA = Boolean(snap.val());
    applyMaintenanceUI();
  }, () => {});
  const u2 = onValue(ref(db, "maintenance/active"), snap => {
    maintStateB = Boolean(snap.val());
    applyMaintenanceUI();
  }, () => {});
  maintenanceUnsub = () => { try { u1(); } catch {} try { u2(); } catch {} };
}

function listenModeratorsList() {
  if (moderatorsUnsub) { try { moderatorsUnsub(); } catch {} }
  moderatorsUnsub = onValue(ref(db, "moderators"), snap => {
    moderatorsMapCache = snap.exists() ? snap.val() : {};
    renderModeratorsAdminList();
  });
}

function renderModeratorsAdminList() {
  const box = $("moderatorsUsersList");
  if (!box) return;
  const entries = Object.entries(moderatorsMapCache || {}).filter(([, v]) => Boolean(v));
  if (!entries.length) {
    box.innerHTML = '<span class="muted-chip">لا يوجد مشرفون حاليًا.</span>';
    return;
  }
  box.innerHTML = entries.map(([uid, info]) => {
    const label = typeof info === "object" && info.username ? `@${info.username}` : uid.slice(0, 8);
    return `<span class="verified-chip">🛡 ${esc(label)}</span>`;
  }).join("");
}

function listenVerifiedUsers() {
  if (verifiedUnsub) { try { verifiedUnsub(); } catch {} }
  verifiedUnsub = onValue(ref(db, "verifiedUsers"), snap => {
    verifiedMapCache = snap.exists() ? snap.val() : {};
    syncVerifiedBadges();
    renderChatSidebarList();
    renderVerifiedUsersAdminList();
    if (activeChatId) {
      document.querySelectorAll(".message:not(.mine) .msg-sender-verified").forEach(el => {
        const uid = el.dataset.uid;
        el.classList.toggle("hidden", !isUserVerified(uid, usersCache[uid]));
      });
    }
  });
}

function renderVerifiedUsersAdminList() {
  const box = $("verifiedUsersList");
  if (!box) return;
  const entries = Object.entries(verifiedMapCache || {}).filter(([, v]) => {
    if (v === false) return false;
    if (typeof v === "object" && v !== null) return Boolean(v.verified);
    return Boolean(v);
  });
  if (!entries.length) {
    box.innerHTML = '<span class="muted-chip">لا يوجد حسابات موثّقة حاليًا.</span>';
    return;
  }
  box.innerHTML = entries.map(([uid, info]) => {
    const label = typeof info === "object" && info.username ? `@${info.username}` : uid.slice(0, 8);
    return `<span class="verified-chip"><span class="tg-verified-badge mini-badge"></span>${esc(label)}</span>`;
  }).join("");
}

function listenPresence() {
  if (presenceUnsub) { try { presenceUnsub(); } catch {} }
  presenceUnsub = onValue(ref(db, "presence"), snap => {
    presenceCache = snap.exists() ? snap.val() : {};
    renderChatSidebarList();
    updateActiveChatPresenceBadge();
  }, err => console.warn("Presence listener:", err?.code || err));
}

function isUserOnline(uid) {
  if (!uid) return false;
  if (me && uid === me.uid) return !Boolean(profile?.hideOnline);
  if (presenceCache?.[uid]?.hidden) return false;
  return Boolean(presenceCache?.[uid]?.online);
}

function updateActiveChatPresenceBadge() {
  const badge = $("chatPresenceBadge");
  if (!badge || !selectedChat) return;
  if (selectedChat.kind === "group") {
    const membersCount = Object.keys(selectedChat.members || {}).length || 1;
    badge.textContent = `${membersCount} أعضاء`;
    badge.className = "presence-pill group-pill";
    return;
  }
  const online = isUserOnline(selectedChat.uid);
  badge.textContent = online ? "متصل" : "غير متصل";
  badge.className = "presence-pill " + (online ? "online" : "offline");
}

const unreadMsgSets = {};
const watchedUnreadChats = new Set();

function recomputeUnreadCount(cId) {
  const s = unreadMsgSets[cId];
  unreadCounts[cId] = s ? s.size : 0;
}

function isMessageTrulyUnread(m) {
  if (!m || !me) return false;
  if (m.sender === me.uid) return false;
  if (m.read === true) return false;
  if (m.deletedForEveryone) return false;
  if (m.deletedFor && m.deletedFor[me.uid]) return false;
  return true;
}

function watchChatUnreadMessages(cId, senderFallbackName) {
  if (!cId || !me || watchedUnreadChats.has(cId)) return;
  watchedUnreadChats.add(cId);
  if (!unreadMsgSets[cId]) unreadMsgSets[cId] = new Set();

  const msgsRef = query(ref(db, `chats/${cId}/messages`), limitToLast(60));
  const syncMsgUnread = async (key, m, isNewAddition = false) => {
    const viewingNow = activeChatId === cId && !document.hidden && document.hasFocus();
    if (m && m.sender !== me.uid && !m.read && viewingNow) {
      update(ref(db, `chats/${cId}/messages/${key}`), { read: true, readAt: Date.now() }).catch(() => {});
      unreadMsgSets[cId].delete(key);
      recomputeUnreadCount(cId);
      renderChatSidebarList();
      return;
    }

    if (isMessageTrulyUnread(m)) {
      unreadMsgSets[cId].add(key);
    } else {
      unreadMsgSets[cId].delete(key);
    }
    recomputeUnreadCount(cId);
    renderChatSidebarList();

    if (isNewAddition && m && m.sender !== me.uid && !m.read && !viewingNow && !notifiedMsgIds.has(key)) {
      notifiedMsgIds.add(key);
      if ((m.createdAt || 0) >= appBootedAt - 15000) {
        const senderP = await getUserProfileCached(m.sender);
        triggerIncomingMessageAlert(senderP || { displayName: senderFallbackName || "مستخدم" }, m);
      }
    }
  };

  const uAdd = onChildAdded(msgsRef, snap => syncMsgUnread(snap.key, snap.val(), true));
  const uChg = onChildChanged(msgsRef, snap => syncMsgUnread(snap.key, snap.val(), false));
  const uRem = onChildRemoved(msgsRef, snap => {
    unreadMsgSets[cId]?.delete(snap.key);
    recomputeUnreadCount(cId);
    renderChatSidebarList();
  });

  chatListeners.push(uAdd, uChg, uRem);
}

function listenFriends() {
  if (friendUnsub) { try { friendUnsub(); } catch {} }
  friendUnsub = onValue(ref(db, `friends/${me.uid}`), async snap => {
    friendsCache = snap.exists() ? snap.val() : {};
    for (const [uid, v] of Object.entries(friendsCache)) {
      if (v?.status === "accepted") {
        const p = await getUserProfileCached(uid);
        watchChatUnreadMessages(directChatId(me.uid, uid), p?.displayName || p?.username || "صديق");
      }
    }
    await renderChatSidebarList();
  }, err => console.warn("Friends listener:", err?.code || err));
}

function listenGroups() {
  if (groupsListUnsub) { try { groupsListUnsub(); } catch {} }
  groupsListUnsub = onValue(ref(db, `userGroups/${me.uid}`), async snap => {
    groupsCache = snap.exists() ? snap.val() : {};
    groupsDataCache = {};
    for (const [gid, meta] of Object.entries(groupsCache)) {
      if (!meta) continue;
      try {
        const gSnap = await get(ref(db, `groups/${gid}`));
        if (gSnap.exists()) {
          groupsDataCache[gid] = { id: gid, ...gSnap.val() };
          watchChatUnreadMessages(groupChatId(gid), gSnap.val().name || "مجموعة");
        }
      } catch {}
    }
    await renderChatSidebarList();
  });
}

async function getUserProfileCached(uid, forceRefresh = false) {
  if (!uid) return null;
  if (!forceRefresh && usersCache[uid]) return usersCache[uid];
  try {
    const s = await get(ref(db, `users/${uid}`));
    if (s.exists()) {
      usersCache[uid] = s.val();
      return usersCache[uid];
    }
  } catch {}
  return null;
}

async function renderChatSidebarList() {
  const list = $("friendsList");
  if (!list || !me) return;
  const query = $("friendSearch").value.trim().toLowerCase();
  const fragment = document.createDocumentFragment();
  let count = 0;

  for (const [gid] of Object.entries(groupsCache || {})) {
    const g = groupsDataCache[gid];
    if (!g) continue;
    const gTitle = g.name || "مجموعة";
    if (query && !gTitle.toLowerCase().includes(query)) continue;

    const cId = groupChatId(gid);
    const unread = activeChatId === cId ? 0 : (unreadCounts[cId] || 0);
    const row = document.createElement("div");
    row.className = "person-row" + (activeChatId === cId ? " selected" : "");

    const av = document.createElement("div");
    av.className = "avatar group-avatar";
    renderGroupAvatarElement(av, g);

    const info = document.createElement("div");
    info.className = "person-info";
    info.innerHTML = `<div class="name-with-badge"><b>${esc(gTitle)}</b><span class="group-tag">مجموعة</span></div><small>${Object.keys(g.members || {}).length || 1} أعضاء</small>`;

    row.appendChild(av);
    row.appendChild(info);

    if (unread > 0) {
      const badge = document.createElement("span");
      badge.className = "unread-msg-badge";
      badge.textContent = unread > 99 ? "99+" : String(unread);
      row.appendChild(badge);
    }

    row.addEventListener("click", () => openGroupChat(g));
    fragment.appendChild(row);
    count++;
  }

  const entries = Object.entries(friendsCache).filter(([, v]) => v?.status === "accepted");
  for (const [uid] of entries) {
    const p = await getUserProfileCached(uid);
    if (!p) continue;
    if (query && !`${p.username || ""} ${p.displayName || ""}`.toLowerCase().includes(query)) continue;

    const cId = directChatId(me.uid, uid);
    const unread = activeChatId === cId ? 0 : (unreadCounts[cId] || 0);
    const online = isUserOnline(uid);
    const verified = isUserVerified(uid, p);
    const row = document.createElement("div");
    row.className = "person-row" + (activeChatId === cId ? " selected" : "");

    const av = document.createElement("div");
    av.className = "avatar";
    renderAvatarElement(av, p, "ص");

    const statusDot = document.createElement("span");
    statusDot.className = "row-presence-dot " + (online ? "online" : "offline");
    statusDot.title = online ? "متصل الآن" : "غير متصل";

    const info = document.createElement("div");
    info.className = "person-info";
    info.innerHTML = `<div class="name-with-badge"><b>${esc(p.displayName || p.username)}</b>${verified ? '<span class="tg-verified-badge" title="حساب موثّق"></span>' : ""}</div><small>@${esc(p.username)} • <span class="${online ? "txt-online" : "txt-offline"}">${online ? "متصل" : "غير متصل"}</span></small>`;

    row.appendChild(av);
    row.appendChild(statusDot);
    row.appendChild(info);

    if (unread > 0) {
      const badge = document.createElement("span");
      badge.className = "unread-msg-badge";
      badge.textContent = unread > 99 ? "99+" : String(unread);
      row.appendChild(badge);
    }

    row.addEventListener("click", () => openDirectChat(uid, p));
    fragment.appendChild(row);
    count++;
  }

  list.innerHTML = "";
  if (!count) {
    list.innerHTML = '<div class="empty-state">لا توجد محادثات بعد.<br>أضف صديقًا أو أنشئ مجموعة للبدء.</div>';
  } else {
    list.appendChild(fragment);
  }
}

$("friendSearch").addEventListener("input", renderChatSidebarList);

function openCreateGroupModal() {
  draftGroupMembers = [];
  $("groupNameInput").value = "";
  $("groupMemberHandleInput").value = "";
  $("createGroupError").textContent = "";
  renderDraftGroupMembers();
  show("createGroupModal");
  $("groupNameInput").focus();
}

$("createGroupBtn").onclick = openCreateGroupModal;
$("addGroupBottomBtn").onclick = openCreateGroupModal;
$("welcomeGroup").onclick = openCreateGroupModal;

function renderDraftGroupMembers() {
  const box = $("draftGroupMembersList");
  if (!box) return;
  if (!draftGroupMembers.length) {
    box.innerHTML = '<span class="muted-chip">سيتم إضافتك تلقائيًا كمشرف مؤسس.</span>';
    return;
  }
  box.innerHTML = draftGroupMembers.map((m, idx) =>
    `<span class="member-chip">@${esc(m.username)} <button type="button" class="chip-rm" data-idx="${idx}">×</button></span>`
  ).join("");
  box.querySelectorAll(".chip-rm").forEach(btn => {
    btn.onclick = () => {
      draftGroupMembers.splice(Number(btn.dataset.idx), 1);
      renderDraftGroupMembers();
    };
  });
}

async function findUidByInputUsername(rawInput) {
  const clean = (rawInput || "").trim().replace(/^@+/, "");
  if (!clean) return null;
  const key = usernameKey(clean);
  const snap = await get(ref(db, `usernames/${key}`));
  if (snap.exists()) {
    const uid = snap.val();
    const uSnap = await get(ref(db, `users/${uid}`));
    const uData = uSnap.exists() ? uSnap.val() : {};
    return { uid, username: uData.username || clean, displayName: uData.displayName || uData.username || clean, key };
  }
  for (const [uid, u] of Object.entries(usersCache)) {
    if (usernameKey(u?.username || "") === key) {
      return { uid, username: u.username, displayName: u.displayName || u.username, key };
    }
  }
  return null;
}

$("addGroupMemberChipBtn").onclick = async () => {
  $("createGroupError").textContent = "";
  const found = await findUidByInputUsername($("groupMemberHandleInput").value);
  if (!found) {
    $("createGroupError").textContent = "لم يتم العثور على مستخدم بهذا اليوزر.";
    return;
  }
  if (found.uid === me.uid) {
    $("createGroupError").textContent = "أنت موجود في المجموعة بالفعل.";
    return;
  }
  if (draftGroupMembers.some(m => m.uid === found.uid)) {
    $("createGroupError").textContent = "هذا العضو مضاف بالفعل للقائمة.";
    return;
  }
  draftGroupMembers.push(found);
  $("groupMemberHandleInput").value = "";
  renderDraftGroupMembers();
};

$("confirmCreateGroupBtn").onclick = async () => {
  $("createGroupError").textContent = "";
  const gName = $("groupNameInput").value.trim();
  if (gName.length < 2) {
    $("createGroupError").textContent = "اكتب اسم مجموعة واضح (حرفين على الأقل).";
    return;
  }
  try {
    const newRef = push(ref(db, "groups"));
    const gid = newRef.key;
    const members = { [me.uid]: true };
    const admins = { [me.uid]: true };
    draftGroupMembers.forEach(m => { members[m.uid] = true; });

    const groupPayload = {
      name: gName,
      owner: me.uid,
      members,
      admins,
      createdAt: Date.now()
    };

    const updates = {
      [`groups/${gid}`]: groupPayload
    };
    Object.keys(members).forEach(uid => {
      updates[`userGroups/${uid}/${gid}`] = { name: gName, joinedAt: Date.now() };
    });

    await update(ref(db), updates);
    hide("createGroupModal");
    toast(`تم إنشاء مجموعة "${gName}"`);
    groupsDataCache[gid] = { id: gid, ...groupPayload };
    groupsCache[gid] = { name: gName };
    openGroupChat({ id: gid, ...groupPayload });
  } catch (e) {
    $("createGroupError").textContent = "تعذر إنشاء المجموعة: " + (e.code || e.message);
  }
};


function canSendInSelectedChat() {
  if (!selectedChat || !me) return false;
  if (selectedChat.kind !== "group") return true;
  if (!selectedChat.onlyAdminsCanSend) return true;
  return Boolean(selectedChat.owner === me.uid || selectedChat.admins?.[me.uid]);
}

function syncGroupWritePermissionUI() {
  const bar = $("groupWriteRestrictionBar");
  const comp = document.querySelector(".composer");
  const inp = $("messageInput");
  if (!selectedChat || selectedChat.kind !== "group") {
    bar?.classList.add("hidden");
    comp?.classList.remove("composer-locked");
    if (inp) inp.disabled = false;
    return;
  }
  const allowed = canSendInSelectedChat();
  bar?.classList.toggle("hidden", allowed);
  comp?.classList.toggle("composer-locked", !allowed);
  if (inp) inp.disabled = !allowed;
}

function isGroupCreator() {
  if (!selectedChat || selectedChat.kind !== "group" || !me) return false;
  return Boolean(selectedChat.owner === me.uid);
}

function canManageCurrentGroup() {
  if (!selectedChat || selectedChat.kind !== "group" || !me) return false;
  return Boolean(selectedChat.admins?.[me.uid] || selectedChat.owner === me.uid);
}

$("groupAdminsBtn").onclick = async () => {
  if (!selectedChat || selectedChat.kind !== "group") return;
  $("groupManageMsg").textContent = "";
  $("manageAddMemberHandle").value = "";
  $("manageGroupTitle").textContent = `إدارة: ${selectedChat.name}`;

  const isCreator = isGroupCreator();
  const canManage = canManageCurrentGroup();
  $("groupOwnerControlsSection")?.classList.toggle("hidden", !isCreator);
  $("groupNameEditSection")?.classList.toggle("hidden", !canManage);
  if ($("manageGroupNameInput")) $("manageGroupNameInput").value = selectedChat.name || "";
  renderGroupAvatarElement($("groupLogoPreview"), selectedChat);
  syncGroupPermissionButtons();
  $("groupAddMemberSection")?.classList.toggle("hidden", !canManage);

  await renderGroupMembersManageList();
  show("groupManageModal");
};

$("groupLogoFileInput")?.addEventListener("change", async e => {
  const file = e.target.files?.[0];
  if (!file || !selectedChat || selectedChat.kind !== "group" || !isGroupCreator()) return;
  if (!file.type.startsWith("image/")) {
    $("groupManageMsg").textContent = "اختر ملف صورة فقط للوجو المجموعة.";
    e.target.value = "";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    $("groupManageMsg").textContent = "حجم اللوجو يجب ألا يتجاوز 5 ميجابايت.";
    e.target.value = "";
    return;
  }
  try {
    $("groupManageMsg").textContent = "جاري ضغط ورفع لوجو المجموعة إلى Storage...";
    const url = await uploadMediaToStorageFirst(
      `groupLogos/${selectedChat.id}/${Date.now()}_logo.jpg`,
      file,
      { allowTinyAvatarFallback: true }
    );

    await update(ref(db, `groups/${selectedChat.id}`), { photoURL: url, logoURL: url });
    selectedChat.photoURL = url;
    selectedChat.logoURL = url;
    if (groupsDataCache[selectedChat.id]) {
      groupsDataCache[selectedChat.id].photoURL = url;
      groupsDataCache[selectedChat.id].logoURL = url;
    }
    renderGroupAvatarElement($("groupLogoPreview"), selectedChat);
    renderGroupAvatarElement($("chatAvatar"), selectedChat);
    renderChatSidebarList();
    $("groupManageMsg").textContent = "تم تحديث لوجو المجموعة بنجاح.";
    toast("تم تحديث لوجو المجموعة");
  } catch (err) {
    $("groupManageMsg").textContent = "تعذر تحديث اللوجو: " + (err.code || err.message);
  }
  e.target.value = "";
});

$("removeGroupLogoBtn")?.addEventListener("click", async () => {
  if (!selectedChat || selectedChat.kind !== "group" || !isGroupCreator()) return;
  try {
    await update(ref(db, `groups/${selectedChat.id}`), { photoURL: "", logoURL: "" });
    selectedChat.photoURL = "";
    selectedChat.logoURL = "";
    if (groupsDataCache[selectedChat.id]) {
      groupsDataCache[selectedChat.id].photoURL = "";
      groupsDataCache[selectedChat.id].logoURL = "";
    }
    renderGroupAvatarElement($("groupLogoPreview"), selectedChat);
    renderGroupAvatarElement($("chatAvatar"), selectedChat);
    renderChatSidebarList();
    $("groupManageMsg").textContent = "تمت إزالة لوجو المجموعة.";
    toast("تمت إزالة لوجو المجموعة");
  } catch (err) {
    $("groupManageMsg").textContent = "تعذر إزالة اللوجو: " + (err.code || err.message);
  }
});


function syncGroupPermissionButtons() {
  const onlyAdmins = Boolean(selectedChat?.onlyAdminsCanSend);
  $("allowAllSendBtn")?.classList.toggle("active", !onlyAdmins);
  $("adminsOnlySendBtn")?.classList.toggle("active", onlyAdmins);
}

$("allowAllSendBtn")?.addEventListener("click", async () => {
  if (!selectedChat || selectedChat.kind !== "group" || !isGroupCreator()) return;
  try {
    await update(ref(db, `groups/${selectedChat.id}`), { onlyAdminsCanSend: false });
    selectedChat.onlyAdminsCanSend = false;
    syncGroupPermissionButtons();
    syncGroupWritePermissionUI();
    $("groupManageMsg").textContent = "تم السماح لجميع أعضاء المجموعة بالكتابة.";
    toast("الكتابة متاحة للجميع الآن");
  } catch (e) {
    $("groupManageMsg").textContent = "تعذر تحديث صلاحية الكتابة: " + (e.code || e.message);
  }
});

$("adminsOnlySendBtn")?.addEventListener("click", async () => {
  if (!selectedChat || selectedChat.kind !== "group" || !isGroupCreator()) return;
  try {
    await update(ref(db, `groups/${selectedChat.id}`), { onlyAdminsCanSend: true });
    selectedChat.onlyAdminsCanSend = true;
    syncGroupPermissionButtons();
    syncGroupWritePermissionUI();
    $("groupManageMsg").textContent = "تم قصر الكتابة على المشرفين ومنشئ المجموعة فقط.";
    toast("الكتابة للمشرفين فقط الآن");
  } catch (e) {
    $("groupManageMsg").textContent = "تعذر تحديث صلاحية الكتابة: " + (e.code || e.message);
  }
});


$("saveGroupNameBtn")?.addEventListener("click", async () => {
  if (!selectedChat || selectedChat.kind !== "group" || !canManageCurrentGroup()) return;
  const nextName = ($("manageGroupNameInput")?.value || "").trim();
  if (nextName.length < 2) {
    $("groupManageMsg").textContent = "اكتب اسم مجموعة واضح (حرفين على الأقل).";
    return;
  }
  try {
    await update(ref(db, `groups/${selectedChat.id}`), { name: nextName });
    selectedChat.name = nextName;
    if (groupsDataCache[selectedChat.id]) groupsDataCache[selectedChat.id].name = nextName;
    if (groupsCache[selectedChat.id]) groupsCache[selectedChat.id].name = nextName;
    $("chatName").textContent = nextName;
    $("manageGroupTitle").textContent = `إدارة: ${nextName}`;
    await renderChatSidebarList();
    $("groupManageMsg").textContent = "تم تغيير اسم المجموعة بنجاح.";
    toast("تم تغيير اسم المجموعة");
  } catch (e) {
    $("groupManageMsg").textContent = "تعذر تغيير اسم المجموعة: " + (e.code || e.message);
  }
});

async function renderGroupMembersManageList() {
  const box = $("groupMembersManageList");
  if (!box || !selectedChat || selectedChat.kind !== "group") return;
  const members = Object.keys(selectedChat.members || {});
  const admins = selectedChat.admins || {};
  const creatorMode = isGroupCreator();

  box.innerHTML = "";
  for (const uid of members) {
    const u = await getUserProfileCached(uid, true) || { username: uid.slice(0, 8), displayName: "مستخدم" };
    const isOwnerRow = selectedChat.owner === uid;
    const isAdm = Boolean(admins[uid] || isOwnerRow);
    const isSelf = uid === me.uid;

    const row = document.createElement("div");
    row.className = "group-member-row";

    const roleBadges = [
      isOwnerRow ? '<span class="owner-role-tag">منشئ المجموعة</span>' : "",
      !isOwnerRow && isAdm ? '<span class="admin-role-tag">مشرف</span>' : ""
    ].filter(Boolean).join(" ");

    const info = document.createElement("div");
    info.innerHTML = `<b>${esc(u.displayName || u.username)}</b> <small>@${esc(u.username)}</small> ${roleBadges}`;

    const actions = document.createElement("div");
    actions.className = "member-row-btns";

    if (creatorMode && !isOwnerRow && !isSelf) {
      const toggleAdmBtn = document.createElement("button");
      toggleAdmBtn.type = "button";
      toggleAdmBtn.className = "mini-action-btn";
      toggleAdmBtn.textContent = isAdm ? "إزالة المشرف" : "إضافة مشرف";
      toggleAdmBtn.onclick = async () => {
        try {
          if (isAdm) {
            await remove(ref(db, `groups/${selectedChat.id}/admins/${uid}`));
            toast(`تمت إزالة إشراف @${u.username}`);
          } else {
            await set(ref(db, `groups/${selectedChat.id}/admins/${uid}`), true);
            toast(`تمت إضافة @${u.username} كمشرف`);
          }
          $("groupManageMsg").textContent = isAdm ? `تمت إزالة إشراف @${u.username}` : `تمت إضافة @${u.username} كمشرف`;
        } catch (e) {
          $("groupManageMsg").textContent = "تعذر تحديث المشرف: " + (e.code || e.message);
        }
      };
      actions.appendChild(toggleAdmBtn);

      const kickBtn = document.createElement("button");
      kickBtn.type = "button";
      kickBtn.className = "kick-member-btn";
      kickBtn.textContent = "إزالة شخص";
      kickBtn.onclick = async () => {
        try {
          await remove(ref(db, `groups/${selectedChat.id}/members/${uid}`));
          await remove(ref(db, `groups/${selectedChat.id}/admins/${uid}`)).catch(() => {});
          await remove(ref(db, `userGroups/${uid}/${selectedChat.id}`)).catch(() => {});
          if (selectedChat.members) delete selectedChat.members[uid];
          if (selectedChat.admins) delete selectedChat.admins[uid];
          await renderGroupMembersManageList();
          updateActiveChatPresenceBadge();
          $("groupManageMsg").textContent = `تمت إزالة @${u.username} من المجموعة.`;
          toast(`تمت إزالة @${u.username}`);
        } catch (e) {
          $("groupManageMsg").textContent = "تعذر إزالة الشخص: " + (e.code || e.message);
        }
      };
      actions.appendChild(kickBtn);
    }

    if (isSelf) {
      const leaveBtn = document.createElement("button");
      leaveBtn.type = "button";
      leaveBtn.className = "leave-group-btn";
      leaveBtn.textContent = "خروج من المجموعة";
      leaveBtn.onclick = async () => {
        try {
          const gid = selectedChat.id;
          await remove(ref(db, `groups/${gid}/members/${me.uid}`));
          await remove(ref(db, `groups/${gid}/admins/${me.uid}`)).catch(() => {});
          await remove(ref(db, `userGroups/${me.uid}/${gid}`));
          delete groupsCache[gid];
          delete groupsDataCache[gid];
          hide("groupManageModal");
          cleanupChatListeners();
          selectedChat = null;
          activeChatId = null;
          hide("chatPanel");
          show("welcomePanel");
          $("appView").classList.remove("chat-open");
          await renderChatSidebarList();
          toast("تم خروجك من المجموعة.");
        } catch (e) {
          $("groupManageMsg").textContent = "تعذر الخروج من المجموعة: " + (e.code || e.message);
        }
      };
      actions.appendChild(leaveBtn);
    }

    row.appendChild(info);
    row.appendChild(actions);
    box.appendChild(row);
  }
}

$("manageAddMemberBtn").onclick = async () => {
  if (!selectedChat || selectedChat.kind !== "group") return;
  $("groupManageMsg").textContent = "";
  const found = await findUidByInputUsername($("manageAddMemberHandle").value);
  if (!found) {
    $("groupManageMsg").textContent = "لم يتم العثور على مستخدم بهذا اليوزر.";
    return;
  }
  try {
    await update(ref(db), {
      [`groups/${selectedChat.id}/members/${found.uid}`]: true,
      [`userGroups/${found.uid}/${selectedChat.id}`]: { name: selectedChat.name, joinedAt: Date.now() }
    });
    $("manageAddMemberHandle").value = "";
    $("groupManageMsg").textContent = `تمت إضافة @${found.username} إلى المجموعة.`;
    toast(`تمت إضافة @${found.username}`);
  } catch (e) {
    $("groupManageMsg").textContent = "تعذر إضافة العضو: " + (e.code || e.message);
  }
};

function listenRequests() {
  if (requestUnsub) { try { requestUnsub(); } catch {} }
  requestUnsub = onValue(ref(db, `friendRequests/${me.uid}`), async snap => {
    requestCache = snap.exists() ? snap.val() : {};
    const list = $("requestsList");
    const incoming = Object.entries(requestCache).filter(([, r]) => r?.status === "pending");
    $("requestCount").textContent = incoming.length;
    list.innerHTML = "";

    for (const [fromUid] of incoming) {
      const p = await getUserProfileCached(fromUid, true);
      if (!p) continue;

      const row = document.createElement("div");
      row.className = "person-row";

      const av = document.createElement("div");
      av.className = "avatar";
      renderAvatarElement(av, p, "ص");

      const info = document.createElement("div");
      info.className = "person-info";
      info.innerHTML = `<b>${esc(p.displayName || p.username)}</b><small>@${esc(p.username)}</small><div class="request-actions"><button class="accept-small modern-btn" type="button">قبول</button><button class="reject-small modern-btn" type="button">رفض</button></div>`;
      info.querySelector(".accept-small").onclick = () => acceptRequest(fromUid);
      info.querySelector(".reject-small").onclick = () => remove(ref(db, `friendRequests/${me.uid}/${fromUid}`));

      row.appendChild(av);
      row.appendChild(info);
      list.appendChild(row);
    }

    if (!incoming.length) {
      list.innerHTML = '<div class="empty-state">لا توجد طلبات إضافة جديدة.</div>';
    }
  }, err => console.warn("Requests listener:", err?.code || err));
}

$("addFriendOpen").onclick = $("welcomeAdd").onclick = () => {
  $("friendError").textContent = "";
  $("friendUsername").value = "";
  show("addFriendModal");
  $("friendUsername").focus();
};

document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => hide(b.dataset.close));

async function sendFriendRequest() {
  const raw = $("friendUsername").value.trim();
  $("friendError").textContent = "";

  if (!isValidHandle(raw)) {
    $("friendError").textContent = "اكتب يوزر صحيح من 2 إلى 40 حرفًا أو إيموجي.";
    return;
  }

  const key = usernameKey(raw);
  try {
    const s = await get(ref(db, `usernames/${key}`));
    if (!s.exists()) {
      $("friendError").textContent = "اليوزر ده غير موجود.";
      return;
    }

    const targetUid = s.val();
    if (targetUid === me.uid) {
      $("friendError").textContent = "مينفعش تضيف نفسك.";
      return;
    }

    const alreadyFriend = await get(ref(db, `friends/${me.uid}/${targetUid}`));
    if (alreadyFriend.exists() && alreadyFriend.val()?.status === "accepted") {
      $("friendError").textContent = "الشخص ده صديقك بالفعل.";
      return;
    }

    const incomingFromTarget = await get(ref(db, `friendRequests/${me.uid}/${targetUid}`));
    if (incomingFromTarget.exists() && incomingFromTarget.val()?.status === "pending") {
      await update(ref(db), {
        [`friends/${me.uid}/${targetUid}`]: { status: "accepted", since: Date.now() },
        [`friends/${targetUid}/${me.uid}`]: { status: "accepted", since: Date.now() },
        [`friendRequests/${me.uid}/${targetUid}`]: null,
        [`friendRequests/${targetUid}/${me.uid}`]: null
      });
      toast("تم قبول الطلب المتبادل وإضافة الصديق بنجاح.");
      hide("addFriendModal");
      return;
    }

    const existingSent = await get(ref(db, `friendRequests/${targetUid}/${me.uid}`));
    if (existingSent.exists() && existingSent.val()?.status === "pending") {
      toast("تم إرسال الطلب بالفعل لهذا الحساب.");
      hide("addFriendModal");
      return;
    }

    await set(ref(db, `friendRequests/${targetUid}/${me.uid}`), {
      from: me.uid,
      to: targetUid,
      status: "pending",
      createdAt: Date.now()
    });

    toast("تم إرسال طلب الإضافة بنجاح.");
    hide("addFriendModal");
    $("friendUsername").value = "";
  } catch (e) {
    $("friendError").textContent = "فشل إرسال الطلب: " + (e.code || e.message);
  }
}

$("sendRequest").addEventListener("click", sendFriendRequest);
$("friendUsername").addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    sendFriendRequest();
  }
});

async function acceptRequest(fromUid) {
  try {
    const updates = {
      [`friends/${me.uid}/${fromUid}`]: { status: "accepted", since: Date.now() },
      [`friends/${fromUid}/${me.uid}`]: { status: "accepted", since: Date.now() },
      [`friendRequests/${me.uid}/${fromUid}`]: null,
      [`friendRequests/${fromUid}/${me.uid}`]: null
    };
    await update(ref(db), updates);
    toast("تمت إضافة الصديق بنجاح.");
    renderChatSidebarList();
  } catch (e) {
    toast("تعذر قبول الطلب: " + (e.code || e.message));
  }
}

document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
  $("friendsList").classList.toggle("hidden", tab.dataset.tab !== "friends");
  $("requestsList").classList.toggle("hidden", tab.dataset.tab !== "requests");
}));

function openSettingsModal() {
  if (!profile) return;
  $("settingsError").textContent = "";
  $("devStatusMsg").textContent = "";
  $("settingsDisplayName").value = profile.displayName || "";
  $("settingsUsernameInput").value = profile.username || "";
  if ($("hideOnlinePrivacyToggle")) $("hideOnlinePrivacyToggle").checked = Boolean(profile.hideOnline);
  renderAvatarElement($("settingsAvatarPreview"), profile, "W");
  mountQuickEmojiBars();
  if (isDeveloper) {
    show("developerPanel");
    renderVerifiedUsersAdminList();
  } else {
    hide("developerPanel");
  }
  show("settingsModal");
}

$("settingsOpenBtn").onclick = openSettingsModal;
$("profileCardTrigger").onclick = openSettingsModal;

$("avatarFileInput").addEventListener("change", async e => {
  const file = e.target.files?.[0];
  if (!file || !me) return;
  if (!file.type.startsWith("image/")) {
    $("settingsError").textContent = "اختر ملف صورة فقط.";
    e.target.value = "";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    $("settingsError").textContent = "حجم صورة البروفايل يجب ألا يتجاوز 5 ميجابايت.";
    e.target.value = "";
    return;
  }
  try {
    $("settingsError").textContent = "جاري ضغط ورفع صورة البروفايل إلى Storage...";
    const url = await uploadMediaToStorageFirst(
      `avatars/${me.uid}/${Date.now()}_avatar.jpg`,
      file,
      { allowTinyAvatarFallback: true }
    );

    profile = { ...profile, photoURL: url };
    await update(ref(db, `users/${me.uid}`), { photoURL: url });
    usersCache[me.uid] = profile;
    renderAvatarElement($("settingsAvatarPreview"), profile, "W");
    refreshMyProfileHeader();
    $("settingsError").textContent = "";
    toast("تم تحديث صورة البروفايل.");
  } catch (err) {
    $("settingsError").textContent = "تعذر تحديث الصورة: " + (err.code || err.message);
  }
  e.target.value = "";
});

$("removeAvatarBtn").onclick = async () => {
  if (!me || !profile) return;
  try {
    profile = { ...profile, photoURL: "" };
    await update(ref(db, `users/${me.uid}`), { photoURL: "" });
    usersCache[me.uid] = profile;
    renderAvatarElement($("settingsAvatarPreview"), profile, "W");
    refreshMyProfileHeader();
    toast("تمت إزالة صورة البروفايل.");
  } catch (e) {
    toast("تعذر إزالة الصورة.");
  }
};

$("saveSettingsBtn").onclick = async () => {
  if (!me || !profile) return;
  const newDisplayName = $("settingsDisplayName").value.trim();
  const newUsername = $("settingsUsernameInput").value.trim();
  const hideOnlineVal = Boolean($("hideOnlinePrivacyToggle")?.checked);
  $("settingsError").textContent = "";

  if (!isValidHandle(newUsername)) {
    $("settingsError").textContent = "اليوزر لازم يكون من 2 إلى 40 حرفًا أو إيموجي.";
    return;
  }

  const newKey = usernameKey(newUsername);
  const oldKey = profile.usernameKey || usernameKey(profile.username || "");

  try {
    if (newKey !== oldKey) {
      const newKeyRef = ref(db, `usernames/${newKey}`);
      const tx = await runTransaction(newKeyRef, current => {
        if (current === null || current === me.uid) return me.uid;
        return undefined;
      });
      if (!tx.committed) {
        $("settingsError").textContent = "اليوزر الجديد محجوز لحساب آخر.";
        return;
      }
      if (oldKey) {
        await remove(ref(db, `usernames/${oldKey}`)).catch(() => {});
      }
    } else {
      await set(ref(db, `usernames/${newKey}`), me.uid).catch(() => {});
    }

    const updatedData = {
      ...profile,
      displayName: newDisplayName || newUsername,
      username: newUsername,
      usernameKey: newKey,
      hideOnline: hideOnlineVal
    };

    await update(ref(db, `users/${me.uid}`), {
      displayName: updatedData.displayName,
      username: updatedData.username,
      usernameKey: updatedData.usernameKey,
      hideOnline: updatedData.hideOnline
    });
    set(ref(db, `presence/${me.uid}`), { online: !hideOnlineVal, hidden: hideOnlineVal, lastSeen: Date.now(), username: updatedData.username }).catch(() => {});

    profile = updatedData;
    usersCache[me.uid] = updatedData;
    refreshMyProfileHeader();
    renderChatSidebarList();
    hide("settingsModal");
    toast("تم حفظ الإعدادات وتحديث اليوزر.");
  } catch (e) {
    $("settingsError").textContent = "فشل حفظ الإعدادات: " + (e.code || e.message);
  }
};

$("devVerifyBtn").onclick = async () => {
  if (!isDeveloper) return;
  $("devStatusMsg").textContent = "";
  const found = await findUidByInputUsername($("devTargetUsername").value);
  if (!found) {
    $("devStatusMsg").textContent = "لم يتم العثور على مستخدم بهذا اليوزر.";
    return;
  }
  try {
    await set(ref(db, `verifiedUsers/${found.uid}`), {
      verified: true,
      username: found.username,
      verifiedBy: me.email,
      verifiedAt: Date.now()
    });
    verifiedMapCache[found.uid] = { verified: true, username: found.username };
    syncVerifiedBadges();
    renderChatSidebarList();
    renderVerifiedUsersAdminList();
    $("devStatusMsg").textContent = `تم توثيق @${found.username} بنجاح.`;
    toast(`تم توثيق @${found.username}`);
  } catch (e) {
    $("devStatusMsg").textContent = "تعذر التوثيق: " + (e.code || e.message);
  }
};

$("devUnverifyBtn").onclick = async () => {
  if (!isDeveloper) return;
  $("devStatusMsg").textContent = "";
  const found = await findUidByInputUsername($("devTargetUsername").value);
  if (!found) {
    $("devStatusMsg").textContent = "لم يتم العثور على مستخدم بهذا اليوزر.";
    return;
  }
  try {
    await set(ref(db, `verifiedUsers/${found.uid}`), false);
    await remove(ref(db, `verifiedUsers/${found.uid}`)).catch(() => {});
    verifiedMapCache[found.uid] = false;
    syncVerifiedBadges();
    renderChatSidebarList();
    renderVerifiedUsersAdminList();
    $("devStatusMsg").textContent = `تمت إزالة التوثيق عن @${found.username} بنجاح.`;
    toast(`تمت إزالة التوثيق عن @${found.username}`);
  } catch (e) {
    $("devStatusMsg").textContent = "تعذر إزالة التوثيق: " + (e.code || e.message);
  }
};


$("devAddModBtn").onclick = async () => {
  if (!isDeveloper) return;
  $("devStatusMsg").textContent = "";
  const found = await findUidByInputUsername($("devTargetUsername").value);
  if (!found) {
    $("devStatusMsg").textContent = "لم يتم العثور على مستخدم بهذا اليوزر.";
    return;
  }
  try {
    await update(ref(db), {
      [`moderators/${found.uid}`]: {
        uid: found.uid,
        username: found.username,
        addedBy: me.email,
        addedAt: Date.now()
      },
      [`users/${found.uid}/role`]: "moderator"
    });
    $("devStatusMsg").textContent = `تمت إضافة @${found.username} كمشرف بنجاح.`;
    toast(`تمت إضافة @${found.username} كمشرف`);
  } catch (e) {
    $("devStatusMsg").textContent = "تعذر إضافة المشرف: " + (e.code || e.message);
  }
};

$("devRemoveModBtn").onclick = async () => {
  if (!isDeveloper) return;
  $("devStatusMsg").textContent = "";
  const found = await findUidByInputUsername($("devTargetUsername").value);
  if (!found) {
    $("devStatusMsg").textContent = "لم يتم العثور على مستخدم بهذا اليوزر.";
    return;
  }
  try {
    await update(ref(db), {
      [`moderators/${found.uid}`]: null,
      [`users/${found.uid}/role`]: "user"
    });
    $("devStatusMsg").textContent = `تمت إزالة الإشراف عن @${found.username}.`;
    toast(`تمت إزالة الإشراف عن @${found.username}`);
  } catch (e) {
    $("devStatusMsg").textContent = "تعذر إزالة المشرف: " + (e.code || e.message);
  }
};

$("toggleMaintenanceBtn").onclick = async () => {
  if (!isDeveloper) return;
  const nextState = !isMaintenanceActive;
  try {
    await set(ref(db, "siteSettings/maintenanceMode"), nextState);
    $("devStatusMsg").textContent = nextState
      ? "تم إيقاف الموقع للصيانة وتظهر الرسالة الآن لجميع المستخدمين."
      : "تم إعادة تشغيل الموقع للجميع.";
    toast(nextState ? "تم تفعيل وضع الصيانة الفوري" : "تم تشغيل الموقع");
  } catch (e) {
    try {
      await set(ref(db, "maintenance/active"), nextState);
      $("devStatusMsg").textContent = nextState
        ? "تم إيقاف الموقع للصيانة (عبر مسار الصيانة الاحتياطي)."
        : "تم إعادة تشغيل الموقع للجميع.";
      toast(nextState ? "تم تفعيل وضع الصيانة الفوري" : "تم تشغيل الموقع");
    } catch (e2) {
      $("devStatusMsg").textContent = "تعذر تغيير حالة الصيانة: حدّث قواعد Firebase Realtime Database للسماح بالكتابة على siteSettings أو maintenance.";
    }
  }
};

$("devDeleteUserBtn").onclick = async () => {
  if (!isDeveloper) return;
  $("devStatusMsg").textContent = "";
  const found = await findUidByInputUsername($("devTargetUsername").value);
  if (!found) {
    $("devStatusMsg").textContent = "لم يتم العثور على مستخدم بهذا اليوزر.";
    return;
  }
  try {
    const targetUid = found.uid;
    const uSnap = await get(ref(db, `users/${targetUid}`));
    const uData = uSnap.exists() ? uSnap.val() : {};
    const keysToDelete = new Set([found.key]);
    if (uData.usernameKey) keysToDelete.add(usernameKey(uData.usernameKey));
    if (uData.username) keysToDelete.add(usernameKey(uData.username));

    for (const k of keysToDelete) {
      if (k) await remove(ref(db, `usernames/${k}`)).catch(() => {});
    }
    await set(ref(db, `verifiedUsers/${targetUid}`), false).catch(() => {});
    await remove(ref(db, `verifiedUsers/${targetUid}`)).catch(() => {});
    await remove(ref(db, `presence/${targetUid}`)).catch(() => {});
    await remove(ref(db, `users/${targetUid}`)).catch(() => {});
    delete usersCache[targetUid];

    if (me && targetUid === me.uid) {
      profile = null;
      hide("settingsModal");
      hide("appView");
      show("usernameView");
      toast("تم حذف اليوزر الخاص بك، يمكنك إدخال يوزر جديد.");
      return;
    }

    $("devStatusMsg").textContent = `تم حذف اليوزر @${found.username} بالكامل.`;
    $("devTargetUsername").value = "";
    renderChatSidebarList();
    renderVerifiedUsersAdminList();
    toast(`تم حذف اليوزر @${found.username}`);
  } catch (e) {
    $("devStatusMsg").textContent = "تعذر حذف اليوزر: " + (e.code || e.message);
  }
};

function updateTypingActivity(state) {
  if (!activeChatId || !me) return;
  if (lastActivityState === state) return;
  lastActivityState = state;
  const actRef = ref(db, `chats/${activeChatId}/typing/${me.uid}`);
  if (state) {
    set(actRef, { state, updatedAt: Date.now() }).catch(() => {});
    onDisconnect(actRef).remove().catch(() => {});
  } else {
    remove(actRef).catch(() => {});
  }
}

$("messageInput").addEventListener("input", () => {
  autoResizeComposer();
  if (!activeChatId || !me) return;
  if ($("messageInput").value.trim().length > 0) {
    updateTypingActivity("typing");
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => updateTypingActivity(""), 2200);
  } else {
    updateTypingActivity("");
  }
});

async function openDirectChat(uid, p) {
  cleanupChatListeners();
  selectedChat = { kind: "user", uid, ...p };
  activeChatId = directChatId(me.uid, uid);
  unreadCounts[activeChatId] = 0;
  if (unreadMsgSets[activeChatId]) unreadMsgSets[activeChatId].clear();
  lastActivityState = "";

  hide("groupAdminsBtn");
  syncGroupWritePermissionUI();
  show("voiceCall");
  show("videoCall");

  await Promise.all([
    set(ref(db, `chats/${activeChatId}/members/${me.uid}`), true),
    set(ref(db, `chats/${activeChatId}/members/${uid}`), true)
  ]).catch(console.warn);

  $("chatName").textContent = p.displayName || p.username;
  $("chatHandle").textContent = "@" + p.username;
  renderAvatarElement($("chatAvatar"), p, "ص");
  updateActiveChatPresenceBadge();
  syncVerifiedBadges();

  show("chatPanel");
  hide("welcomePanel");
  $("appView").classList.add("chat-open");
  await renderChatSidebarList();
  attachChatMessageListeners(p.displayName || p.username || "مستخدم");
}

async function openGroupChat(g) {
  cleanupChatListeners();
  selectedChat = { kind: "group", ...g };
  activeChatId = groupChatId(g.id);
  unreadCounts[activeChatId] = 0;
  if (unreadMsgSets[activeChatId]) unreadMsgSets[activeChatId].clear();
  lastActivityState = "";

  show("groupAdminsBtn");
  hide("voiceCall");
  hide("videoCall");

  $("chatName").textContent = g.name || "مجموعة";
  $("chatHandle").textContent = "مجموعة دردشة";
  $("chatAvatar").className = "avatar group-avatar";
  renderGroupAvatarElement($("chatAvatar"), g);
  updateActiveChatPresenceBadge();
  syncVerifiedBadges();

  show("chatPanel");
  hide("welcomePanel");
  $("appView").classList.add("chat-open");
  syncGroupWritePermissionUI();
  await renderChatSidebarList();

  groupDetailUnsub = onValue(ref(db, `groups/${g.id}`), snap => {
    if (!snap.exists() || !snap.val().members?.[me.uid]) {
      delete groupsCache[g.id];
      delete groupsDataCache[g.id];
      if (activeChatId === groupChatId(g.id)) {
        cleanupChatListeners();
        selectedChat = null;
        activeChatId = null;
        hide("chatPanel");
        show("welcomePanel");
        $("appView").classList.remove("chat-open");
        syncGroupWritePermissionUI();
      }
      renderChatSidebarList();
      return;
    }
    selectedChat = { kind: "group", id: g.id, ...snap.val() };
    groupsDataCache[g.id] = { id: g.id, ...snap.val() };
    $("chatName").textContent = selectedChat.name || "مجموعة";
    renderGroupAvatarElement($("chatAvatar"), selectedChat);
    syncGroupWritePermissionUI();
    if (!$("groupManageModal").classList.contains("hidden")) {
      renderGroupAvatarElement($("groupLogoPreview"), selectedChat);
      syncGroupPermissionButtons();
      renderGroupMembersManageList();
    }
  });

  attachChatMessageListeners(g.name || "مجموعة");
}

function attachChatMessageListeners(peerLabel) {
  const area = $("messages");
  area.innerHTML = '<div class="empty-state">ابدأ المحادثة برسالة لطيفة 👋</div>';

  const typingRef = ref(db, `chats/${activeChatId}/typing`);
  typingUnsub = onValue(typingRef, snap => {
    const ind = $("typingIndicator");
    if (!snap.exists()) {
      ind.classList.add("hidden");
      return;
    }
    const entries = Object.entries(snap.val() || {}).filter(([uid, val]) =>
      uid !== me.uid && val?.state && (Date.now() - (val.updatedAt || 0) < 8000)
    );
    if (!entries.length) {
      ind.classList.add("hidden");
      return;
    }
    const [, firstVal] = entries[0];
    ind.textContent = firstVal.state === "recording" ? "جاري تسجيل مقطع صوتي..." : "يكتب الآن...";
    ind.classList.remove("hidden");
  });

  const msgsRef = query(ref(db, `chats/${activeChatId}/messages`), limitToLast(120));
  const onAdded = onChildAdded(msgsRef, async snap => {
    const m = snap.val();
    if (!m) return;
    notifiedMsgIds.add(snap.key);
    unreadCounts[activeChatId] = 0;

    const isActuallyViewing = !document.hidden && document.hasFocus();
    if (m.sender !== me.uid && !m.read && isActuallyViewing) {
      update(ref(db, `chats/${activeChatId}/messages/${snap.key}`), { read: true, readAt: Date.now() }).catch(() => {});
    } else if (m.sender !== me.uid && notificationsEnabled && (document.hidden || !document.hasFocus()) && (m.createdAt || 0) >= appBootedAt - 15000) {
      const senderP = await getUserProfileCached(m.sender);
      triggerIncomingMessageAlert(senderP || { displayName: peerLabel }, m);
    }

    upsertMessageBubble(snap.key, m);
  });

  const onChanged = onChildChanged(msgsRef, snap => {
    const m = snap.val();
    if (m) upsertMessageBubble(snap.key, m);
  });

  const onRemoved = onChildRemoved(msgsRef, snap => {
    const el = area.querySelector(`[data-msg-id="${CSS.escape(snap.key)}"]`);
    if (el) el.remove();
  });

  chatListeners.push(onAdded, onChanged, onRemoved);
}

document.addEventListener("click", () => {
  document.querySelectorAll(".msg-quick-reactions.open").forEach(el => {
    el.classList.remove("open");
    el.querySelector(".msg-all-stickers")?.classList.remove("open");
  });
});

window.addEventListener("focus", () => {
  if (!activeChatId || !me) return;
  unreadCounts[activeChatId] = 0;
  renderChatSidebarList();
  get(ref(db, `chats/${activeChatId}/messages`)).then(snap => {
    if (!snap.exists()) return;
    if (unreadMsgSets[activeChatId]) unreadMsgSets[activeChatId].clear();
    snap.forEach(child => {
      const m = child.val();
      if (m && m.sender !== me.uid && !m.read) {
        update(ref(db, `chats/${activeChatId}/messages/${child.key}`), { read: true, readAt: Date.now() }).catch(() => {});
      }
    });
  }).catch(() => {});
});

function buildMessageBubbleContent(msgId, m) {
  const mine = m.sender === me.uid;
  const deletedForMe = Boolean(m.deletedFor?.[me.uid]);
  const deletedForEveryone = Boolean(m.deletedForEveryone);

  if (deletedForMe) return null;

  const div = document.createElement("div");
  div.className = "message" + (mine ? " mine" : "");
  div.dataset.msgId = msgId;

  const senderObj = usersCache[m.sender] || (selectedChat?.kind === "user" ? selectedChat : null);
  const senderVer = !mine && isUserVerified(m.sender, senderObj);
  const senderName = senderObj?.displayName || senderObj?.username || (selectedChat?.kind === "user" ? (selectedChat.displayName || selectedChat.username) : "عضو");
  const senderBadgeHtml = !mine
    ? `<div class="msg-sender-row"><span class="msg-sender-name">${esc(senderName)}</span><span class="tg-verified-badge msg-sender-verified ${senderVer ? "" : "hidden"}" data-uid="${esc(m.sender)}" title="حساب موثّق"></span></div>`
    : "";

  if (deletedForEveryone) {
    div.classList.add("deleted-msg");
    div.innerHTML = `${senderBadgeHtml}<p class="deleted-text">🚫 تم حذف هذه الرسالة</p><time>${esc(new Date(m.createdAt || Date.now()).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }))}</time>`;
    return div;
  }

  let body = "";
  if (m.type === "audio") {
    body = `<audio class="msg-audio" controls preload="metadata" src="${esc(m.url)}"></audio>`;
  } else if (m.type === "file") {
    const safeRawUrl = isSafeMediaUrl(m.url) ? m.url : "#";
    const url = esc(safeRawUrl);
    if (m.contentType?.startsWith("image/")) {
      body = `<a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="صورة مرفقة"></a>`;
    } else if (m.contentType?.startsWith("video/")) {
      body = `<video class="msg-video" controls preload="metadata" src="${url}"></video>`;
    } else {
      body = `<a href="${url}" target="_blank" rel="noopener">📎 ${esc(m.fileName || "ملف مرفق")}</a>`;
    }
  } else {
    const editedTag = m.edited ? ` <span class="edited-tag">(معدّلة)</span>` : "";
    body = `<p>${esc(m.text)}${editedTag}</p>`;
  }

  const reactionsObj = m.reactions || {};
  const counts = {};
  Object.values(reactionsObj).forEach(emo => {
    if (!emo) return;
    counts[emo] = (counts[emo] || 0) + 1;
  });

  const pillsHtml = Object.entries(counts)
    .map(([emo, cnt]) => {
      const active = reactionsObj[me.uid] === emo ? " mine-react" : "";
      return `<button type="button" class="react-pill${active}" data-react="${esc(emo)}">${emo}<span>${cnt}</span></button>`;
    })
    .join("");

  const timeStr = new Date(m.createdAt || Date.now()).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  const readReceiptHtml = mine
    ? `<span class="read-receipt ${m.read ? "seen" : "sent"}" title="${m.read ? "تمت القراءة" : "تم الإرسال"}">${m.read ? "✓✓" : "✓"}</span>`
    : "";

  const reactionPickerHtml = `
    <div class="msg-quick-reactions">
      ${QUICK_REACTION_CHOICES.map(r => `<button type="button" class="quick-react-btn" data-pick-react="${r}">${r}</button>`).join("")}
      <button type="button" class="quick-react-btn quick-react-more" data-open-more-react="1" title="جميع الملصقات">+</button>
      <div class="msg-all-stickers">
        ${ALL_REACTION_STICKERS.map(st => `<button type="button" class="sticker-pick-btn" data-pick-react="${st}">${st}</button>`).join("")}
      </div>
    </div>
  `;

  const actionBtns = [`<button type="button" class="msg-act-btn act-react" title="تفاعل">☺</button>`];
  if (mine && m.type === "text") {
    actionBtns.push(`<button type="button" class="msg-act-btn act-edit" title="تعديل">✎</button>`);
  }
  actionBtns.push(`<button type="button" class="msg-act-btn act-del" title="حذف">🗑</button>`);

  div.innerHTML = `
    <div class="msg-actions-bar">${actionBtns.join("")}</div>
    ${reactionPickerHtml}
    ${senderBadgeHtml}
    ${body}
    <div class="reactions-row">${pillsHtml}</div>
    <div class="msg-meta"><time>${timeStr}</time>${readReceiptHtml}</div>
  `;

  const reactBar = div.querySelector(".msg-quick-reactions");
  const allStickersBox = div.querySelector(".msg-all-stickers");

  div.querySelector(".act-react")?.addEventListener("click", e => {
    e.stopPropagation();
    document.querySelectorAll(".msg-quick-reactions.open").forEach(el => {
      if (el !== reactBar) {
        el.classList.remove("open");
        el.querySelector(".msg-all-stickers")?.classList.remove("open");
      }
    });
    const willOpen = !reactBar.classList.contains("open");
    reactBar.classList.toggle("open", willOpen);
    if (!willOpen) allStickersBox?.classList.remove("open");
  });

  div.querySelector("[data-open-more-react]")?.addEventListener("click", e => {
    e.stopPropagation();
    allStickersBox?.classList.toggle("open");
  });

  div.querySelectorAll("[data-pick-react]").forEach(btn => {
    btn.addEventListener("click", async e => {
      e.stopPropagation();
      const chosen = btn.dataset.pickReact;
      const currentMine = reactionsObj[me.uid];
      const nextVal = currentMine === chosen ? null : chosen;
      await set(ref(db, `chats/${activeChatId}/messages/${msgId}/reactions/${me.uid}`), nextVal).catch(() => {});
      reactBar.classList.remove("open");
      allStickersBox?.classList.remove("open");
    });
  });

  div.querySelectorAll(".react-pill").forEach(pill => {
    pill.addEventListener("click", async e => {
      e.stopPropagation();
      const emo = pill.dataset.react;
      const nextVal = reactionsObj[me.uid] === emo ? null : emo;
      await set(ref(db, `chats/${activeChatId}/messages/${msgId}/reactions/${me.uid}`), nextVal).catch(() => {});
    });
  });

  div.querySelector(".act-edit")?.addEventListener("click", e => {
    e.stopPropagation();
    pendingEditMsg = { msgId, currentText: m.text || "" };
    $("editMessageInput").value = m.text || "";
    show("editMessageModal");
    $("editMessageInput").focus();
  });

  div.querySelector(".act-del")?.addEventListener("click", e => {
    e.stopPropagation();
    pendingDeleteMsg = { msgId, isMine: mine };
    $("deleteForEveryoneBtn").classList.toggle("hidden", !mine);
    show("deleteMessageModal");
  });

  return div;
}

function upsertMessageBubble(msgId, m) {
  const area = $("messages");
  if (!area) return;
  const empty = area.querySelector(".empty-state");
  if (empty) empty.remove();

  const existing = area.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`);
  const fresh = buildMessageBubbleContent(msgId, m);

  if (!fresh) {
    if (existing) existing.remove();
    return;
  }

  if (existing) {
    existing.replaceWith(fresh);
  } else {
    area.appendChild(fresh);
    area.scrollTop = area.scrollHeight;
  }
}

$("confirmEditMessageBtn").onclick = async () => {
  if (!pendingEditMsg || !activeChatId) return;
  const newText = $("editMessageInput").value.trim();
  if (!newText) return;
  try {
    await update(ref(db, `chats/${activeChatId}/messages/${pendingEditMsg.msgId}`), {
      text: newText,
      edited: true,
      editedAt: Date.now()
    });
    hide("editMessageModal");
    pendingEditMsg = null;
    toast("تم تعديل الرسالة.");
  } catch (e) {
    toast("تعذر تعديل الرسالة.");
  }
};

$("deleteForMeBtn").onclick = async () => {
  if (!pendingDeleteMsg || !activeChatId || !me) return;
  try {
    await set(ref(db, `chats/${activeChatId}/messages/${pendingDeleteMsg.msgId}/deletedFor/${me.uid}`), true);
    hide("deleteMessageModal");
    pendingDeleteMsg = null;
    toast("تم حذف الرسالة لديك.");
  } catch (e) {
    toast("تعذر حذف الرسالة.");
  }
};

$("deleteForEveryoneBtn").onclick = async () => {
  if (!pendingDeleteMsg || !activeChatId || !pendingDeleteMsg.isMine) return;
  try {
    await update(ref(db, `chats/${activeChatId}/messages/${pendingDeleteMsg.msgId}`), {
      deletedForEveryone: true,
      text: "",
      url: "",
      deletedAt: Date.now()
    });
    hide("deleteMessageModal");
    pendingDeleteMsg = null;
    toast("تم حذف الرسالة لدى الجميع.");
  } catch (e) {
    toast("تعذر حذف الرسالة لدى الجميع.");
  }
};

async function sendText() {
  if (!canSendInSelectedChat()) { toast("الكتابة في هذه المجموعة متاحة للمشرفين فقط."); return; }
  const text = $("messageInput").value.trim();
  if (!text || !activeChatId) return;
  $("messageInput").value = "";
  autoResizeComposer();
  updateTypingActivity("");
  try {
    await push(ref(db, `chats/${activeChatId}/messages`), {
      sender: me.uid,
      text,
      type: "text",
      read: false,
      createdAt: Date.now()
    });
  } catch (e) {
    toast("تعذر إرسال الرسالة: " + (e.code || e.message));
  }
}

$("sendMessage").onclick = sendText;
$("messageInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendText();
  }
});

function formatSec(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

async function startVoiceRecording() {
  if (!activeChatId) { toast("اختر محادثة أو مجموعة أولًا."); return; }
  if (!canSendInSelectedChat()) { toast("الكتابة في هذه المجموعة متاحة للمشرفين فقط."); return; }
  if (!isSecure() || !navigator.mediaDevices?.getUserMedia) {
    toast("تسجيل الصوت يحتاج HTTPS وإذن الميكروفون.");
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    const recOpts = MediaRecorder.isTypeSupported?.("audio/webm;codecs=opus")
      ? { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 32000 }
      : { audioBitsPerSecond: 32000 };
    mediaRecorder = new MediaRecorder(stream, recOpts);
    mediaRecorder.ondataavailable = ev => {
      if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
    };
    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      clearInterval(recInterval);
      updateTypingActivity("");
      const shouldSend = isRecordingVoice === "send";
      isRecordingVoice = false;
      hide("voiceRecordingBar");
      show("messageInput");
      show("voiceRecordBtn");
      show("sendMessage");

      if (!shouldSend || !audioChunks.length) return;
      const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
      if (blob.size > MAX_VOICE_BYTES) {
        toast("اجعل المقطع الصوتي أقصر (الحد الأقصى 2 ميجابايت).");
        return;
      }
      try {
        toast("جاري رفع المقطع الصوتي إلى Storage...");
        const url = await uploadMediaToStorageFirst(
          `chatUploads/${activeChatId}/${me.uid}/${Date.now()}_voice.webm`,
          blob
        );
        await push(ref(db, `chats/${activeChatId}/messages`), {
          sender: me.uid,
          type: "audio",
          url,
          fileName: "voice_note.webm",
          contentType: blob.type || "audio/webm",
          read: false,
          createdAt: Date.now()
        });
        toast("تم إرسال المقطع الصوتي.");
      } catch (err) {
        toast("فشل إرسال المقطع الصوتي.");
      }
    };

    isRecordingVoice = true;
    recSeconds = 0;
    $("recTimer").textContent = "00:00";
    hide("messageInput");
    hide("voiceRecordBtn");
    hide("sendMessage");
    show("voiceRecordingBar");
    updateTypingActivity("recording");

    mediaRecorder.start();
    recInterval = setInterval(() => {
      recSeconds++;
      $("recTimer").textContent = formatSec(recSeconds);
      updateTypingActivity("recording");
    }, 1000);
  } catch (e) {
    toast("تعذر الوصول للميكروفون.");
  }
}

$("voiceRecordBtn").onclick = startVoiceRecording;
$("cancelVoiceBtn").onclick = () => {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    isRecordingVoice = "cancel";
    mediaRecorder.stop();
  }
};
$("sendVoiceBtn").onclick = () => {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    isRecordingVoice = "send";
    mediaRecorder.stop();
  }
};

$("fileInput").addEventListener("change", async e => {
  const file = e.target.files?.[0];
  if (!file || !activeChatId) return;
  if (!canSendInSelectedChat()) {
    toast("الكتابة وإرسال الملفات في هذه المجموعة متاحة للمشرفين فقط.");
    e.target.value = "";
    return;
  }
  if (file.size > MAX_CHAT_FILE_BYTES) {
    toast("الحد الأقصى لحجم الملف أو الصورة 5 ميجابايت.");
    e.target.value = "";
    return;
  }
  try {
    const isImg = file.type?.startsWith("image/");
    toast(isImg ? "جاري ضغط الصورة ورفعها إلى Storage..." : "جاري رفع الملف إلى Storage...");
    const safeName = file.name.replace(/[^\w.\-]/g, "_");
    const finalName = isImg && file.type !== "image/gif" ? safeName.replace(/\.[^.]+$/, "") + ".jpg" : safeName;
    const url = await uploadMediaToStorageFirst(
      `chatUploads/${activeChatId}/${me.uid}/${Date.now()}_${finalName}`,
      file
    );

    await push(ref(db, `chats/${activeChatId}/messages`), {
      sender: me.uid,
      type: "file",
      url,
      fileName: file.name,
      contentType: isImg && file.type !== "image/gif" ? "image/jpeg" : (file.type || "application/octet-stream"),
      read: false,
      createdAt: Date.now()
    });
    toast("تم رفع وإرسال الملف بنجاح (رابط Storage فقط).");
  } catch (err) {
    toast(err.message || "تعذر رفع الملف إلى Storage.");
  }
  e.target.value = "";
});

function clearActiveCallPeerListeners() {
  activeCallListeners.forEach(fn => { try { fn(); } catch {} });
  activeCallListeners = [];
}

async function startCall(kind) {
  if (!selectedChat || selectedChat.kind !== "user") {
    toast("اختر صديقًا للمكالمة.");
    return;
  }
  if (!isSecure()) {
    toast("المكالمات تحتاج اتصال HTTPS آمن.");
    return;
  }

  let stream = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === "video" });
  } catch (mediaErr) {
    if (kind === "video") {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        kind = "audio";
        toast("الكاميرا غير متاحة، تم التحويل إلى مكالمة صوتية.");
      } catch (audErr) {
        toast("تعذر الوصول للميكروفون: " + (audErr.message || audErr));
        return;
      }
    } else {
      toast("تعذر الوصول للميكروفون: " + (mediaErr.message || mediaErr));
      return;
    }
  }

  try {
    localStream = stream;
    const callPath = `calls/${selectedChat.uid}/${me.uid}`;
    currentCall = { kind, peer: selectedChat.uid, role: "caller", callPath, earlyCandidates: [] };
    pc = createPeer();
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));

    $("localVideo").srcObject = localStream;
    $("localVideo").style.display = kind === "video" ? "block" : "none";
    $("remoteVideo").style.display = kind === "video" ? "block" : "none";
    $("callAudioAvatar").style.display = kind === "audio" ? "block" : "none";
    show("activeCall");
    $("callStatus").textContent = "جاري الاتصال بـ " + (selectedChat.displayName || selectedChat.username);

    const callRef = ref(db, callPath);
    await remove(callRef).catch(() => {});
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await set(callRef, {
      signalId: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      from: me.uid,
      to: selectedChat.uid,
      kind,
      status: "ringing",
      offer: { type: offer.type, sdp: offer.sdp },
      createdAt: Date.now()
    });
    listenCallAnswer(callPath);
  } catch (e) {
    toast("تعذر بدء المكالمة: " + (e.message || e));
    endCall(false);
  }
}

function createPeer() {
  const peer = new RTCPeerConnection({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" },
      { urls: "stun:stun3.l.google.com:19302" },
      { urls: "stun:stun.services.mozilla.com" }
    ],
    iceCandidatePoolSize: 4
  });

  peer.onicecandidate = e => {
    if (e.candidate && currentCall?.callPath) {
      const path = currentCall.role === "caller"
        ? `${currentCall.callPath}/callerCandidates`
        : `${currentCall.callPath}/calleeCandidates`;
      push(ref(db, path), e.candidate.toJSON()).catch(() => {});
    }
  };

  peer.ontrack = e => {
    const stream = e.streams?.[0];
    if (!stream) return;
    if (currentCall?.kind === "video") {
      $("remoteVideo").srcObject = stream;
      $("remoteVideo").play?.().catch(() => {});
    } else {
      $("remoteAudio").srcObject = stream;
      $("remoteAudio").play?.().catch(() => {});
    }
    $("callStatus").textContent = "متصل الآن";
  };

  peer.onconnectionstatechange = () => {
    if (peer.connectionState === "connected") $("callStatus").textContent = "متصل الآن";
    if (peer.connectionState === "connecting") $("callStatus").textContent = "جاري توصيل المكالمة...";
    if (["failed", "disconnected"].includes(peer.connectionState) && currentCall) {
      $("callStatus").textContent = "انقطع الاتصال";
    }
  };

  return peer;
}

async function flushEarlyIceCandidates() {
  if (!pc || !pc.remoteDescription || !currentCall?.earlyCandidates?.length) return;
  const queued = [...currentCall.earlyCandidates];
  currentCall.earlyCandidates = [];
  for (const cand of queued) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(cand));
    } catch {}
  }
}

function listenCallAnswer(path) {
  clearActiveCallPeerListeners();
  const unsub = onValue(ref(db, path), async s => {
    if (!currentCall) return;
    const d = s.val();
    if (!d) return;

    if (d.answer && pc && !pc.currentRemoteDescription) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(d.answer));
        await flushEarlyIceCandidates();
        $("callStatus").textContent = "جاري توصيل الصوت/الفيديو...";
      } catch (e) {
        console.error(e);
      }
    }
    if (d.status === "rejected" || d.status === "ended") {
      toast(d.status === "rejected" ? "تم رفض المكالمة." : "تم إنهاء المكالمة.");
      endCall(false);
    }
  });
  activeCallListeners.push(unsub);
  listenCandidates(path + "/callerCandidates");
  listenCandidates(path + "/calleeCandidates");
}

function listenCandidates(path) {
  const unsub = onChildAdded(ref(db, path), async s => {
    if (!s.exists() || !pc || !currentCall) return;
    const candData = s.val();
    if (pc.remoteDescription) {
      pc.addIceCandidate(new RTCIceCandidate(candData)).catch(() => {});
    } else {
      currentCall.earlyCandidates = currentCall.earlyCandidates || [];
      currentCall.earlyCandidates.push(candData);
    }
  });
  activeCallListeners.push(unsub);
}

function listenIncomingCalls() {
  if (incomingCallUnsub) { try { incomingCallUnsub(); } catch {} }
  const myCallsRef = ref(db, `calls/${me.uid}`);
  const handleSnapshot = async s => {
    const d = s.val();
    const callPath = `calls/${me.uid}/${s.key}`;
    if (!d || d.status !== "ringing" || !d.offer) {
      if (pendingCall?.path === callPath) {
        pendingCall = null;
        hide("incomingCallModal");
      }
      return;
    }

    const sigKey = d.signalId || `${s.key}_${d.createdAt || ""}`;
    if (pendingCall?.signalId === sigKey || handledCallSignals.has(sigKey)) return;

    handledCallSignals.add(sigKey);
    pendingCall = { ...d, signalId: sigKey, key: s.key, path: callPath };

    const senderProfile = await getUserProfileCached(d.from, true) || { username: "مستخدم" };
    $("incomingCallTitle").textContent = d.kind === "video" ? "مكالمة فيديو واردة" : "مكالمة صوتية واردة";
    $("incomingCallFrom").textContent = (senderProfile.displayName || senderProfile.username) + " (@" + senderProfile.username + ")";
    playNotifyBeep();
    if (notificationsEnabled && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification("whatt chatt • مكالمة واردة", {
          body: `${senderProfile.displayName || senderProfile.username} يتصل بك الآن`
        });
      } catch {}
    }
    show("incomingCallModal");
  };

  const u1 = onChildAdded(myCallsRef, handleSnapshot);
  const u2 = onChildChanged(myCallsRef, handleSnapshot);
  incomingCallUnsub = () => { try { u1(); } catch {} try { u2(); } catch {} };
}

$("acceptCall").onclick = async () => {
  if (!pendingCall) return;
  try {
    const d = pendingCall;
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: d.kind === "video" });
    } catch {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      d.kind = "audio";
    }
    localStream = stream;
    currentCall = { kind: d.kind, peer: d.from, role: "callee", callPath: d.path, earlyCandidates: [] };
    pc = createPeer();
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    await pc.setRemoteDescription(new RTCSessionDescription(d.offer));
    await flushEarlyIceCandidates();
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await update(ref(db, d.path), { answer: { type: answer.type, sdp: answer.sdp }, status: "accepted" });

    $("localVideo").srcObject = localStream;
    $("localVideo").style.display = d.kind === "video" ? "block" : "none";
    $("remoteVideo").style.display = d.kind === "video" ? "block" : "none";
    $("callAudioAvatar").style.display = d.kind === "audio" ? "block" : "none";
    hide("incomingCallModal");
    show("activeCall");
    $("callStatus").textContent = "جاري توصيل المكالمة...";
    listenCallAnswer(d.path);
    pendingCall = null;
  } catch (e) {
    toast("تعذر الرد على المكالمة: " + e.message);
    endCall(false);
  }
};

$("rejectCall").onclick = async () => {
  if (pendingCall) {
    await update(ref(db, pendingCall.path), { status: "rejected" }).catch(() => {});
    pendingCall = null;
  }
  hide("incomingCallModal");
};

async function endCall(updateRemote = true) {
  const pathToClean = currentCall?.callPath;
  if (updateRemote && pathToClean) {
    await update(ref(db, pathToClean), { status: "ended" }).catch(() => {});
    setTimeout(() => remove(ref(db, pathToClean)).catch(() => {}), 1500);
  }
  clearActiveCallPeerListeners();
  try {
    pc?.close();
    localStream?.getTracks().forEach(t => t.stop());
  } catch {}
  pc = null;
  localStream = null;
  currentCall = null;
  $("localVideo").srcObject = null;
  $("remoteVideo").srcObject = null;
  $("remoteAudio").srcObject = null;
  hide("activeCall");
  hide("incomingCallModal");
  pendingCall = null;
}

$("endCall").onclick = () => endCall(true);
$("voiceCall").onclick = () => startCall("audio");
$("videoCall").onclick = () => startCall("video");

function syncNotifyButtonUI() {
  const btn = $("notifyBtn");
  if (!btn) return;
  btn.classList.toggle("notify-active", notificationsEnabled);
  btn.title = notificationsEnabled ? "الإشعارات مفعّلة (اضغط للإيقاف)" : "الإشعارات متوقفة (اضغط للتفعيل)";
}

function triggerIncomingMessageAlert(senderProfile, msg) {
  playNotifyBeep();
  const bodyText = msg.type === "audio"
    ? "أرسل مقطعًا صوتيًا 🎙"
    : msg.type === "file"
      ? `أرسل ملفًا: ${msg.fileName || "مرفق"}`
      : (msg.text || "رسالة جديدة");

  toast(`${senderProfile?.displayName || senderProfile?.username || "رسالة جديدة"}: ${bodyText}`);

  if ("Notification" in window && Notification.permission === "granted" && (document.hidden || !document.hasFocus())) {
    try {
      new Notification(`whatt chatt • ${senderProfile?.displayName || senderProfile?.username || "رسالة جديدة"}`, {
        body: bodyText
      });
    } catch {}
  }
}

$("notifyBtn").onclick = async () => {
  if (notificationsEnabled) {
    notificationsEnabled = false;
    localStorage.setItem("whatt_chatt_notify", "false");
    syncNotifyButtonUI();
    toast("تم إيقاف الإشعارات.");
    return;
  }

  notificationsEnabled = true;
  localStorage.setItem("whatt_chatt_notify", "true");
  syncNotifyButtonUI();
  playNotifyBeep();

  if ("Notification" in window && Notification.permission === "default" && isSecure()) {
    try {
      await Notification.requestPermission();
    } catch {}
  }
  toast("تم تفعيل الإشعارات والتنبيهات.");
};

window.addEventListener("beforeunload", () => {
  if (activeChatId && me) {
    remove(ref(db, `chats/${activeChatId}/typing/${me.uid}`)).catch(() => {});
  }
  if (me) {
    set(ref(db, `presence/${me.uid}`), { online: false, lastSeen: Date.now() }).catch(() => {});
  }
});

$("backToList").onclick = () => {
  updateTypingActivity("");
  $("appView").classList.remove("chat-open");
  hide("chatPanel");
  show("welcomePanel");
};

mountQuickEmojiBars();
mountEmojiPicker();
syncNotifyButtonUI();
listenMaintenanceMode();
