// Login + Register page logic (email/password and Google)
if (localStorage.getItem("token")) location.replace("/");
const isRegister = !!$("#confirm");

function say(t) { const m = $("#msg"); m.textContent = t; m.className = "msg error"; }

// Show / hide password
$(".tg").onclick = (e) => { const i = $("#password"); const s = i.type === "password"; i.type = s ? "text" : "password"; e.target.textContent = s ? "Hide" : "Show"; };

$("#form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#email").value.trim(), password = $("#password").value, btn = $("#go"), label = btn.textContent;
  if (isRegister) {
    const name = $("#name").value.trim();
    if (name.length < 2) return say("Enter your name");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) return say("Password needs 8+ characters with letters and numbers");
    if (password !== $("#confirm").value) return say("Passwords do not match");
  } else if (!email || !password) return say("Enter your email and password");
  btn.disabled = true; btn.textContent = "Please wait...";
  try { saveSession(await api(isRegister ? "/api/auth/register" : "/api/auth/login", { method: "POST", body: { name: isRegister ? $("#name").value.trim() : undefined, email, password } })); }
  catch (err) { say(err.message); btn.disabled = false; btn.textContent = label; }
});

// Google button (only shown if GOOGLE_CLIENT_ID is set on the server)
(async () => {
  const { googleClientId } = await api("/api/config").catch(() => ({}));
  if (!googleClientId) { $("#or").classList.add("hide"); return; }
  const start = () => {
    if (!window.google) return setTimeout(start, 200);
    google.accounts.id.initialize({ client_id: googleClientId, callback: async (r) => {
      try { saveSession(await api("/api/auth/google", { method: "POST", body: { credential: r.credential } })); } catch (err) { say(err.message); }
    } });
    google.accounts.id.renderButton($("#gbtn"), { theme: "outline", size: "large", text: isRegister ? "signup_with" : "signin_with", width: 320 });
  };
  start();
})();
