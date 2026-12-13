// RentLoop - Rent out your item page

// Load contact details from backend configuration.
async function loadContactDetails() {
  try {
    const { contactPhone } = await api("/api/config");
    const phone = contactPhone || "";
    const digits = phone.replace(/\D/g, "");

    $("#ph").textContent = phone;

    if (phone) {
      $("#call").href = "tel:" + phone;

      const whatsappNumber =
        digits.length === 10 ? "91" + digits : digits;

      $("#wa").href =
        `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(
          "Hi, I want to rent out my item through RentLoop."
        )}`;

      $("#call").classList.remove("hide");
      $("#wa").classList.remove("hide");
    } else {
      $("#call").classList.add("hide");
      $("#wa").classList.add("hide");
      $("#ph").textContent = "Contact number currently unavailable.";
    }
  } catch (error) {
    $("#ph").textContent = "Contact details could not be loaded.";
    $("#call").classList.add("hide");
    $("#wa").classList.add("hide");
  }
}

// Pre-fill name when the customer is logged in.
const currentUser = user();

if (currentUser) {
  $("#name").value = currentUser.name || "";
}

// Basic form validation.
function validateLeadForm(data) {
  if (!data.name.trim()) {
    return "Please enter your name.";
  }

  if (!/^[0-9+\-\s()]{10,14}$/.test(data.phone.trim())) {
    return "Please enter a valid mobile number.";
  }

  const digits = data.phone.replace(/\D/g, "");

  if (digits.length < 10 || digits.length > 13) {
    return "Mobile number must contain 10 to 13 digits.";
  }

  if (!data.itemName.trim()) {
    return "Please enter the item you want to rent out.";
  }

  if (!data.city.trim()) {
    return "Please enter your city.";
  }

  return "";
}

// Submit callback request.
$("#f").addEventListener("submit", async (e) => {
  e.preventDefault();

  const message = $("#msg");
  const button = $("#go");

  const fields = [
    "name",
    "phone",
    "itemName",
    "expectedRent",
    "city",
    "note"
  ];

  const data = Object.fromEntries(
    fields.map((key) => [
      key,
      $("#" + key).value.trim()
    ])
  );

  const validationError = validateLeadForm(data);

  if (validationError) {
    message.textContent = validationError;
    message.className = "msg error";
    return;
  }

  button.disabled = true;
  button.textContent = "Sending...";

  message.textContent = "";
  message.className = "msg";

  try {
    await api("/api/leads", {
      method: "POST",
      body: data
    });

    message.textContent =
      "✅ Thank you! Your request has been submitted. Our team will contact you soon.";

    message.className = "msg success";

    e.target.reset();

    if (currentUser) {
      $("#name").value = currentUser.name || "";
    }
  } catch (error) {
    message.textContent =
      error.message || "Something went wrong. Please try again.";

    message.className = "msg error";
  } finally {
    button.disabled = false;
    button.textContent = "Request callback →";
  }
});

// Initialize contact buttons.
loadContactDetails();