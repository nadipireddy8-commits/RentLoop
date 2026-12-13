// RentLoop Authentication
// Login, Registration and Google Sign-in.

if (localStorage.getItem("token")) {
  location.replace("/");
}

const isRegister = Boolean($("#confirm"));

// -------------------- MESSAGE --------------------

function say(message) {
  const element = $("#msg");
  element.textContent = message;
  element.className = "msg error";
}

// -------------------- PASSWORD VISIBILITY --------------------

$(".tg").addEventListener("click", (event) => {
  const password = $("#password");
  const isHidden = password.type === "password";

  password.type = isHidden ? "text" : "password";
  event.currentTarget.textContent = isHidden ? "Hide" : "Show";
});

// -------------------- LOGIN / REGISTER --------------------

$("#form").addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = $("#email").value.trim();
  const password = $("#password").value;
  const button = $("#go");
  const originalText = button.textContent;

  // Registration validation
  if (isRegister) {
    const name = $("#name").value.trim();
    const confirmPassword = $("#confirm").value;

    if (name.length < 2) {
      return say("Please enter your name.");
    }

    if (!email) {
      return say("Please enter your email address.");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return say("Please enter a valid email address.");
    }

    if (
      password.length < 8 ||
      !/[A-Za-z]/.test(password) ||
      !/\d/.test(password)
    ) {
      return say(
        "Password must contain at least 8 characters, including letters and numbers."
      );
    }

    if (password !== confirmPassword) {
      return say("Passwords do not match.");
    }

  } else {
    // Login validation
    if (!email || !password) {
      return say("Please enter your email and password.");
    }
  }

  button.disabled = true;
  button.textContent = "Please wait...";

  try {
    const endpoint = isRegister
      ? "/api/auth/register"
      : "/api/auth/login";

    const body = {
      email,
      password
    };

    if (isRegister) {
      body.name = $("#name").value.trim();
    }

    const response = await api(endpoint, {
      method: "POST",
      body
    });

    // Save token and user details, then redirect.
    saveSession(response);

  } catch (error) {
    say(error.message);

    button.disabled = false;
    button.textContent = originalText;
  }
});

// -------------------- GOOGLE SIGN-IN --------------------

async function initializeGoogleSignIn() {
  try {
    const config = await api("/api/config");
    const googleClientId = config.googleClientId;

    if (!googleClientId) {
      $("#or").classList.add("hide");
      return;
    }

    function renderGoogleButton() {
      if (!window.google) {
        setTimeout(renderGoogleButton, 200);
        return;
      }

      google.accounts.id.initialize({
        client_id: googleClientId,

        callback: async (result) => {
          try {
            const response = await api("/api/auth/google", {
              method: "POST",
              body: {
                credential: result.credential
              }
            });

            saveSession(response);

          } catch (error) {
            say(error.message);
          }
        }
      });

      google.accounts.id.renderButton($("#gbtn"), {
        theme: "outline",
        size: "large",
        text: isRegister ? "signup_with" : "signin_with",
        width: 320
      });
    }

    renderGoogleButton();

  } catch (error) {
    console.error("Google Sign-in initialization failed:", error);
    $("#or").classList.add("hide");
  }
}

initializeGoogleSignIn();