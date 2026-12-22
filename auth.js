import {installPickingUi} from "./picking-ui.js?v=pick-pending1";
import { installAdminMenu } from "./admin-menu.js?v=correction2";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { installStockUi } from "./stock-ui.js?v=capacity-exterior2";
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
const stockUi=installStockUi(getFirestore(app));
const pickingUi=installPickingUi(getFirestore(app));
const SHARED_ACCOUNT_UID = "0OMf8hMlmPbhApS0yYvwmkoh6WK2";
const adminMenu=installAdminMenu({config:firebaseConfig,staffAuth:auth,staffUid:SHARED_ACCOUNT_UID,staffDb:getFirestore(app)});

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
  adminMenu.close();
  stockUi.signOut();
  pickingUi.signOut();
  document.getElementById("nameScreen").hidden=true;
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
  stockUi.signIn();
  pickingUi.signIn();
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
    // 調査用にFirebaseのエラーコードだけ表示し、内部メッセージや個人情報は表示しません。
    const code = typeof error?.code === "string" ? error.code : "unknown";
    loginMessage.textContent = "ログインできませんでした（" + code + "）。メールアドレス・パスワード、Firebaseの認証設定を確認してください。";
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "ログイン";
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    adminMenu.close();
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

});

window.addEventListener("pagehide",()=>adminMenu.close());
