import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// Firebase の Web 設定値。API キーは公開前提の識別子で、アクセス制御は Firestore Rules で行います。
const firebaseConfig = {
  apiKey: "AIzaSyAL-nkl1bJYS_wlL-1CFYTgccyMTfzVZIo",
  authDomain: "tanashita-stock-fdeb8.firebaseapp.com",
  projectId: "tanashita-stock-fdeb8",
  storageBucket: "tanashita-stock-fdeb8.firebasestorage.app",
  messagingSenderId: "549622714470",
  appId: "1:549622714470:web:19cc7f29723dbf62ca9da7"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const SHARED_ACCOUNT_UID = "0OMf8hMlmPbhApS0yYvwmkoh6WK2";

const loginScreen = document.getElementById("loginScreen");
const appMain = document.getElementById("app");
const loginForm = document.getElementById("loginForm");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");
const loginMessage = document.getElementById("loginMessage");
const logoutButton = document.getElementById("logoutButton");
const statusLabel = document.getElementById("authStatus");
let requestedQrModeOpened = false;

function showSignedOut(message = "") {
  loginScreen.hidden = false;
  appMain.hidden = true;
  logoutButton.hidden = true;
  statusLabel.textContent = "ログイン";
  loginMessage.textContent = message;
}

function showSignedIn() {
  loginScreen.hidden = true;
  logoutButton.hidden = false;
  statusLabel.textContent = "ログイン中";
  loginMessage.textContent = "";
  window.showOperatorGate?.();
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = loginEmail.value.trim();
  const password = loginPassword.value;
  const submitButton = loginForm.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = "確認中…";
  loginMessage.textContent = "";

  try {
    await signInWithEmailAndPassword(auth, email, password);
    loginForm.reset();
  } catch (error) {
    // アカウントの有無などを推測されないよう、詳細な認証エラーは画面に出しません。
    loginMessage.textContent = "ログインできませんでした。メールアドレスとパスワードを確認してください。";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "ログイン";
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    window.clearOperatorName?.();
    await signOut(auth);
  } finally {
    logoutButton.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    showSignedOut();
    return;
  }

  // 画面表示も共通アカウントに限定する（データ保護の本体はFirestore Rules）。
  if (user.uid !== SHARED_ACCOUNT_UID) {
    await signOut(auth);
    showSignedOut("このアカウントでは利用できません。");
    return;
  }

  showSignedIn();

  // 入庫・出庫QRから開いた場合は、認証完了後に指定画面へ移動する。
  if (!requestedQrModeOpened) {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get("mode");
    const shelf = params.get("shelf");
    if ((mode === "in" || mode === "out") && /^([0-7][0-9])$/.test(shelf || "") && Number(shelf) >= 1 && Number(shelf) <= 79) {
      requestedQrModeOpened = true;
      document.querySelector(`[data-screen="${mode}"]`)?.click();
      const shelfSelect = document.querySelector(`#${mode} select[name="shelf"]`);
      if (shelfSelect) shelfSelect.value = shelf;
    }
  }
});
