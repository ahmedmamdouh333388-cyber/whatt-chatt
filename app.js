import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";
import { getDatabase, ref, get, set, update, push, onValue, onChildAdded, onDisconnect, runTransaction, remove } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";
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

const INITIAL_ADMIN_EMAIL = "ahmedmamdouh333388@gmail.com";
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);
const storage = getStorage(app);

const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: "select_account" });

const $ = id => document.getElementById(id);
let me = null, profile = null, isAdmin = false, selectedFriend = null, activeChatId = null;
let friendsCache = {}, requestCache = {}, messageUnsub = null, friendUnsub = null, requestUnsub = null;
let pc = null, localStream = null, currentCall = null, pendingCall = null, callListeners = [];

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

function toast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}
function show(id) { $(id).classList.remove("hidden"); }
function hide(id) { $(id).classList.add("hidden"); }
function chatId(a, b) { return [a, b].sort().join("_"); }
function usernameKey(s) { return s.trim().toLowerCase(); }
function cleanupListeners() {
  [friendUnsub, requestUnsub, messageUnsub, ...callListeners].forEach(fn => {
    try { fn?.(); } catch {}
  });
  friendUnsub = requestUnsub = messageUnsub = null;
  callListeners = [];
}
function isSecure() { return location.protocol === "https:" || location.hostname === "localhost"; }

$("googleLogin").addEventListener("click", async () => {
  $("loginError").textContent = "";
  try {
    $("loginError").textContent = "جاري تسجيل الدخول عبر Google...";
    await signInWithPopup(auth, provider);
    $("loginError").textContent = "";
  } catch (e) {
    console.error(e);
    $("loginError").textContent = "تعذر تسجيل الدخول: " + (e.code || e.message);
  }
});

$("signOutBtn").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, async user => {
  cleanupListeners();
  me = user;
  profile = null;
  selectedFriend = null;
  activeChatId = null;

  if (!user) {
    show("loginView");
    hide("usernameView");
    hide("appView");
    return;
  }

  try {
    const email = (user.email || "").trim().toLowerCase();
    let admins = [];
    try {
      const adminsSnap = await get(ref(db, "settings/admins"));
      admins = adminsSnap.exists() ? Object.values(adminsSnap.val()) : [];
    } catch {}
    isAdmin = email === INITIAL_ADMIN_EMAIL || admins.some(x => String(x).trim().toLowerCase() === email);

    const snap = await get(ref(db, `users/${user.uid}`));
    if (snap.exists() && snap.val().username) {
      profile = snap.val();
      await update(ref(db, `users/${user.uid}`), {
        email: user.email || profile.email || "",
        displayName: user.displayName || profile.displayName || profile.username,
        photoURL: user.photoURL || profile.photoURL || ""
      }).catch(() => {});
      enterApp();
    } else {
      hide("loginView");
      hide("appView");
      show("usernameView");
    }
  } catch (e) {
    console.error(e);
    toast("تعذر تحميل بيانات الحساب. راجع قواعد Firebase.");
  }
});

$("saveUsername").addEventListener("click", async () => {
  const raw = $("usernameInput").value.trim();
  const key = usernameKey(raw);
  $("usernameError").textContent = "";

  if (!/^[a-zA-Z0-9_]{3,20}$/.test(raw)) {
    $("usernameError").textContent = "اليوزر لازم يكون 3–20 حرفًا إنجليزيًا أو رقمًا أو _.";
    return;
  }

  try {
    const usernameRef = ref(db, `usernames/${key}`);
    const result = await runTransaction(usernameRef, current => current === null ? me.uid : undefined);
    if (!result.committed) {
      $("usernameError").textContent = "اليوزر مستخدم بالفعل، جرّب اسمًا آخر.";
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
    console.error(e);
    $("usernameError").textContent = "فشل حفظ اليوزر. تأكد من قواعد Realtime Database.";
  }
});

function enterApp() {
  hide("loginView");
  hide("usernameView");
  show("appView");
  $("myName").textContent = profile.displayName || profile.username;
  $("myHandle").textContent = "@" + profile.username;
  $("myAvatar").textContent = (profile.displayName || profile.username).slice(0, 1).toUpperCase();

  if (isAdmin) show("adminBadge");
  else hide("adminBadge");

  const presence = ref(db, `presence/${me.uid}`);
  set(presence, { online: true, lastSeen: Date.now(), username: profile.username }).catch(() => {});
  onDisconnect(presence).set({ online: false, lastSeen: Date.now(), username: profile.username }).catch(() => {});

  listenFriends();
  listenRequests();
  listenIncomingCalls();
}

function listenFriends() {
  friendUnsub = onValue(ref(db, `friends/${me.uid}`), async snap => {
    friendsCache = snap.exists() ? snap.val() : {};
    await renderFriends();
  });
}

async function renderFriends() {
  const list = $("friendsList");
  const query = $("friendSearch").value.trim().toLowerCase();
  list.innerHTML = "";

  const entries = Object.entries(friendsCache).filter(([, v]) => v?.status === "accepted");
  for (const [uid] of entries) {
    let p;
    try {
      const s = await get(ref(db, `users/${uid}`));
      p = s.exists() ? s.val() : null;
    } catch {}
    if (!p) continue;
    if (query && !`${p.username} ${p.displayName}`.toLowerCase().includes(query)) continue;

    const row = document.createElement("div");
    row.className = "person-row" + (selectedFriend?.uid === uid ? " selected" : "");
    row.innerHTML = `<div class="avatar">${esc((p.displayName || p.username || "ص").slice(0, 1))}</div><div class="person-info"><b>${esc(p.displayName || p.username)}</b><small>@${esc(p.username)}</small></div>`;
    row.addEventListener("click", () => openChat(uid, p));
    list.appendChild(row);
  }

  if (!list.children.length) {
    list.innerHTML = '<div class="empty-state">لا توجد محادثات بعد.<br>استخدم زر إضافة صديق للبدء.</div>';
  }
}

$("friendSearch").addEventListener("input", renderFriends);

function listenRequests() {
  requestUnsub = onValue(ref(db, `friendRequests/${me.uid}`), async snap => {
    requestCache = snap.exists() ? snap.val() : {};
    const list = $("requestsList");
    const incoming = Object.entries(requestCache).filter(([, r]) => r?.status === "pending");
    $("requestCount").textContent = incoming.length;
    list.innerHTML = "";

    for (const [fromUid] of incoming) {
      let p;
      try {
        const s = await get(ref(db, `users/${fromUid}`));
        p = s.exists() ? s.val() : null;
      } catch {}
      if (!p) continue;

      const row = document.createElement("div");
      row.className = "person-row";
      row.innerHTML = `<div class="avatar">${esc((p.displayName || p.username).slice(0, 1))}</div><div class="person-info"><b>${esc(p.displayName || p.username)}</b><small>@${esc(p.username)}</small><div class="request-actions"><button class="accept-small" type="button">قبول</button><button class="reject-small" type="button">رفض</button></div></div>`;
      row.querySelector(".accept-small").onclick = () => acceptRequest(fromUid);
      row.querySelector(".reject-small").onclick = () => remove(ref(db, `friendRequests/${me.uid}/${fromUid}`));
      list.appendChild(row);
    }

    if (!incoming.length) {
      list.innerHTML = '<div class="empty-state">لا توجد طلبات إضافة جديدة.</div>';
    }
  });
}

$("addFriendOpen").onclick = $("welcomeAdd").onclick = () => {
  show("addFriendModal");
  $("friendUsername").focus();
};

document.querySelectorAll("[data-close]").forEach(b => b.onclick = () => hide(b.dataset.close));

$("sendRequest").addEventListener("click", async () => {
  const key = usernameKey($("friendUsername").value);
  $("friendError").textContent = "";

  if (!/^[a-z0-9_]{3,20}$/.test(key)) {
    $("friendError").textContent = "اكتب يوزر صحيح.";
    return;
  }

  try {
    const s = await get(ref(db, `usernames/${key}`));
    if (!s.exists()) {
      $("friendError").textContent = "اليوزر غير موجود.";
      return;
    }

    const uid = s.val();
    if (uid === me.uid) {
      $("friendError").textContent = "مينفعش تضيف نفسك.";
      return;
    }

    const already = await get(ref(db, `friends/${me.uid}/${uid}`));
    if (already.exists()) {
      $("friendError").textContent = "الشخص ده موجود عندك بالفعل أو الطلب اتبعت.";
      return;
    }

    const old = await get(ref(db, `friendRequests/${me.uid}/${uid}`));
    if (old.exists() && old.val().status === "pending") {
      await update(ref(db), {
        [`friends/${me.uid}/${uid}`]: { status: "accepted", since: Date.now() },
        [`friends/${uid}/${me.uid}`]: { status: "accepted", since: Date.now() },
        [`friendRequests/${me.uid}/${uid}`]: null
      });
      toast("تم قبول الطلب المتبادل وإضافة الصديق.");
      hide("addFriendModal");
      return;
    }

    await set(ref(db, `friendRequests/${uid}/${me.uid}`), {
      from: me.uid,
      to: uid,
      status: "pending",
      createdAt: Date.now()
    });
    toast("تم إرسال طلب الإضافة.");
    hide("addFriendModal");
    $("friendUsername").value = "";
  } catch (e) {
    console.error(e);
    $("friendError").textContent = "فشل إرسال الطلب. راجع قواعد Firebase.";
  }
});

async function acceptRequest(fromUid) {
  const updates = {
    [`friends/${me.uid}/${fromUid}`]: { status: "accepted", since: Date.now() },
    [`friends/${fromUid}/${me.uid}`]: { status: "accepted", since: Date.now() },
    [`friendRequests/${me.uid}/${fromUid}`]: null
  };
  await update(ref(db), updates);
  toast("تمت إضافة الصديق بنجاح.");
  renderFriends();
}

document.querySelectorAll(".tab").forEach(tab => tab.addEventListener("click", () => {
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
  $("friendsList").classList.toggle("hidden", tab.dataset.tab !== "friends");
  $("requestsList").classList.toggle("hidden", tab.dataset.tab !== "requests");
}));

async function openChat(uid, p) {
  selectedFriend = { uid, ...p };
  activeChatId = chatId(me.uid, uid);
  await Promise.all([set(ref(db, `chats/${activeChatId}/members/${me.uid}`), true)]).catch(console.warn);
  $("chatName").textContent = p.displayName || p.username;
  $("chatHandle").textContent = "@" + p.username;
  $("chatAvatar").textContent = (p.displayName || p.username).slice(0, 1);
  show("chatPanel");
  hide("welcomePanel");
  $("appView").classList.add("chat-open");
  await renderFriends();

  if (messageUnsub) messageUnsub();
  const area = $("messages");
  area.innerHTML = "";
  messageUnsub = onChildAdded(ref(db, `chats/${activeChatId}/messages`), snap => renderMessage(snap.key, snap.val()));
}

function renderMessage(id, m) {
  const area = $("messages");
  if (area.querySelector(".empty-state")) area.innerHTML = "";
  const mine = m.sender === me.uid;
  const div = document.createElement("div");
  div.className = "message" + (mine ? " mine" : "");
  let body = "";
  if (m.type === "file") {
    const url = esc(m.url);
    body = m.contentType?.startsWith("image/")
      ? `<a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="صورة مرفقة"></a>`
      : `<a href="${url}" target="_blank" rel="noopener">📎 ${esc(m.fileName || "ملف مرفق")}</a>`;
  } else {
    body = `<p>${esc(m.text)}</p>`;
  }
  const time = new Date(m.createdAt || Date.now()).toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  div.innerHTML = `${body}<time>${time}</time>`;
  area.appendChild(div);
  area.scrollTop = area.scrollHeight;
}

async function sendText() {
  const text = $("messageInput").value.trim();
  if (!text || !activeChatId) return;
  $("messageInput").value = "";
  try {
    await push(ref(db, `chats/${activeChatId}/messages`), {
      sender: me.uid,
      text,
      type: "text",
      createdAt: Date.now()
    });
  } catch (e) {
    console.error(e);
    toast("تعذر إرسال الرسالة. راجع صلاحيات قاعدة البيانات.");
  }
}

$("sendMessage").onclick = sendText;
$("messageInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendText();
  }
});

$("fileInput").addEventListener("change", async e => {
  const file = e.target.files?.[0];
  if (!file || !activeChatId) return;
  if (file.size > 25 * 1024 * 1024) {
    toast("الحد الأقصى لحجم الملف 25 ميجابايت.");
    e.target.value = "";
    return;
  }
  try {
    toast("جاري رفع الملف...");
    const path = `chatUploads/${activeChatId}/${me.uid}/${Date.now()}_${file.name.replace(/[^\w.\-]/g, "_")}`;
    const r = storageRef(storage, path);
    await uploadBytes(r, file);
    const url = await getDownloadURL(r);
    await push(ref(db, `chats/${activeChatId}/messages`), {
      sender: me.uid,
      type: "file",
      url,
      fileName: file.name,
      contentType: file.type || "application/octet-stream",
      createdAt: Date.now()
    });
    toast("تم إرسال الملف.");
  } catch (err) {
    console.error(err);
    toast("فشل رفع الملف. تأكد من تفعيل Firebase Storage وقواعده.");
  }
  e.target.value = "";
});

async function startCall(kind) {
  if (!selectedFriend) { toast("اختار صديق الأول."); return; }
  if (!isSecure()) { toast("المكالمات تحتاج HTTPS."); return; }
  try {
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: kind === "video" });
    currentCall = { kind, peer: selectedFriend.uid, role: "caller", callPath: `calls/${selectedFriend.uid}/${me.uid}` };
    pc = createPeer();
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    $("localVideo").srcObject = localStream;
    $("localVideo").style.display = kind === "video" ? "block" : "none";
    $("remoteVideo").style.display = kind === "video" ? "block" : "none";
    $("callAudioAvatar").style.display = kind === "audio" ? "block" : "none";
    show("activeCall");
    $("callStatus").textContent = "جاري الاتصال بـ " + selectedFriend.username;

    const callRef = ref(db, `calls/${selectedFriend.uid}/${me.uid}`);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await set(callRef, {
      from: me.uid,
      to: selectedFriend.uid,
      kind,
      status: "ringing",
      offer: { type: offer.type, sdp: offer.sdp },
      createdAt: Date.now()
    });
    listenCallAnswer(currentCall.callPath);
  } catch (e) {
    console.error(e);
    toast("تعذر بدء المكالمة: " + (e.message || e));
    endCall(false);
  }
}

function createPeer() {
  const peer = new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }]
  });
  peer.onicecandidate = e => {
    if (e.candidate && currentCall?.callPath) {
      const path = currentCall.role === "caller"
        ? `calls/${currentCall.peer}/${me.uid}/callerCandidates`
        : `calls/${me.uid}/${currentCall.peer}/calleeCandidates`;
      push(ref(db, path), e.candidate.toJSON());
    }
  };
  peer.ontrack = e => {
    const stream = e.streams[0];
    if (currentCall?.kind === "video") $("remoteVideo").srcObject = stream;
    else $("remoteAudio").srcObject = stream;
  };
  peer.onconnectionstatechange = () => {
    if (["connected"].includes(peer.connectionState)) $("callStatus").textContent = "متصل";
    if (["failed", "disconnected", "closed"].includes(peer.connectionState) && currentCall) $("callStatus").textContent = "انقطع الاتصال";
  };
  return peer;
}

function listenCallAnswer(path) {
  const unsub = onValue(ref(db, path), async s => {
    const d = s.val();
    if (d?.answer && !pc.currentRemoteDescription) {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(d.answer));
        listenCandidates(path + "/calleeCandidates");
      } catch (e) {
        console.error(e);
      }
    }
    if (d?.status === "rejected") endCall(false);
  });
  callListeners.push(unsub);
  listenCandidates(path + "/callerCandidates");
}

function listenCandidates(path) {
  const unsub = onChildAdded(ref(db, path), s => {
    if (s.exists() && pc) {
      pc.addIceCandidate(new RTCIceCandidate(s.val())).catch(console.warn);
    }
  });
  callListeners.push(unsub);
}

function listenIncomingCalls() {
  const unsub = onChildAdded(ref(db, `calls/${me.uid}`), async s => {
    const d = s.val();
    if (!d || d.status !== "ringing" || pendingCall) return;
    pendingCall = { ...d, key: s.key, path: `calls/${me.uid}/${s.key}` };
    let p = { username: "مستخدم" };
    try {
      const ps = await get(ref(db, `users/${d.from}`));
      if (ps.exists()) p = ps.val();
    } catch {}
    $("incomingCallTitle").textContent = d.kind === "video" ? "مكالمة فيديو واردة" : "مكالمة صوتية واردة";
    $("incomingCallFrom").textContent = (p.displayName || p.username) + " (@" + p.username + ")";
    show("incomingCallModal");
  });
  callListeners.push(unsub);
}

$("acceptCall").onclick = async () => {
  if (!pendingCall) return;
  try {
    const d = pendingCall;
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: d.kind === "video" });
    currentCall = { kind: d.kind, peer: d.from, role: "callee", callPath: d.path };
    pc = createPeer();
    localStream.getTracks().forEach(t => pc.addTrack(t, localStream));
    await pc.setRemoteDescription(new RTCSessionDescription(d.offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await update(ref(db, d.path), { answer: { type: answer.type, sdp: answer.sdp }, status: "accepted" });
    $("localVideo").srcObject = localStream;
    $("localVideo").style.display = d.kind === "video" ? "block" : "none";
    $("remoteVideo").style.display = d.kind === "video" ? "block" : "none";
    $("callAudioAvatar").style.display = d.kind === "audio" ? "block" : "none";
    hide("incomingCallModal");
    show("activeCall");
    $("callStatus").textContent = "جاري توصيل المكالمة";
    listenCandidates(d.path + "/callerCandidates");
    listenCandidates(d.path + "/calleeCandidates");
    pendingCall = null;
  } catch (e) {
    console.error(e);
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
  if (updateRemote && currentCall?.callPath) {
    await update(ref(db, currentCall.callPath), { status: "ended" }).catch(() => {});
  }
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
  callListeners.forEach(fn => { try { fn(); } catch {} });
  callListeners = [];
}

$("endCall").onclick = () => endCall();
$("voiceCall").onclick = () => startCall("audio");
$("videoCall").onclick = () => startCall("video");

$("notifyBtn").onclick = async () => {
  if (!("Notification" in window)) { toast("المتصفح لا يدعم إشعارات الويب."); return; }
  if (!isSecure()) { toast("الإشعارات تحتاج HTTPS."); return; }
  const p = await Notification.requestPermission();
  if (p === "granted") {
    new Notification("whatt chatt", { body: "تم تفعيل إشعارات هذا المتصفح أثناء استخدام الموقع." });
    toast("تم السماح بإشعارات المتصفح.");
  } else toast("لم يتم السماح بالإشعارات.");
};

window.addEventListener("beforeunload", () => {
  if (me) remove(ref(db, `presence/${me.uid}`)).catch(() => {});
});

$("backToList").onclick = () => {
  $("appView").classList.remove("chat-open");
  hide("chatPanel");
  show("welcomePanel");
};
