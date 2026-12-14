// RentLoop - Owner Product Submission

(async () => {
  const { contactPhone } = await api("/api/config")
    .catch(() => ({ contactPhone: "" }));

  const d = (contactPhone || "").replace(/\D/g, "");

  $("#ph").textContent = contactPhone || "";
  $("#call").href = "tel:" + contactPhone;

  $("#wa").href =
    `https://wa.me/${d.length === 10 ? "91" + d : d}` +
    `?text=${encodeURIComponent("Hi, I want to rent out my product through RentLoop.")}`;

  if (!contactPhone) {
    $("#call").classList.add("hide");
    $("#wa").classList.add("hide");
  }
})();

const u = user();
if (u) $("#name").value = u.name || "";

let uploadedImages = [];

function readImages(files) {
  const m = $("#msg");

  const selected = Array.from(files);

  if (uploadedImages.length + selected.length > 5) {
    m.textContent = "Maximum 5 images allowed.";
    m.className = "msg error";
    return;
  }

  selected.forEach(file => {
    if (!file.type.startsWith("image/")) return;

    if (file.size > 1.5 * 1024 * 1024) {
      m.textContent = `${file.name} exceeds 1.5 MB.`;
      m.className = "msg error";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      uploadedImages.push(reader.result);
      showPreview();
    };

    reader.readAsDataURL(file);
  });
}

$("#cameraFiles").addEventListener("change", e => {
  readImages(e.target.files);
  e.target.value = "";
});

$("#fileImages").addEventListener("change", e => {
  readImages(e.target.files);
  e.target.value = "";
});

function showPreview() {
  $("#preview").innerHTML = uploadedImages.map((src, index) => `
    <div>
      <img src="${src}" alt="Product photo">
      <button type="button" class="btn sm red" data-remove-image="${index}">
        Remove
      </button>
    </div>
  `).join("");
}

$("#preview").addEventListener("click", e => {
  const btn = e.target.closest("[data-remove-image]");
  if (!btn) return;

  uploadedImages.splice(Number(btn.dataset.removeImage), 1);
  showPreview();
});

$("#f").addEventListener("submit", async e => {
  e.preventDefault();

  const m = $("#msg");
  const b = $("#go");

  const links = $("#imageLinks").value
    .split(/\n/)
    .map(x => x.trim())
    .filter(Boolean);

  if (uploadedImages.length + links.length > 5) {
    m.textContent = "Maximum 5 images allowed.";
    m.className = "msg error";
    return;
  }

  if (links.some(x => !/^https:\/\//i.test(x))) {
    m.textContent = "Image links must start with https://";
    m.className = "msg error";
    return;
  }

  b.disabled = true;
  b.textContent = "Submitting...";

  try {
    const body = {
      name: $("#name").value,
      phone: $("#phone").value,
      itemName: $("#itemName").value,
      category: $("#category").value,
      description: $("#description").value,
      actualPrice: $("#actualPrice").value,
      rentPrice: $("#rentPrice").value,
      durationUnit: $("#durationUnit").value,
      deposit: $("#deposit").value,
      condition: $("#condition").value,
      city: $("#city").value,
      area: $("#area").value,
      note: $("#note").value,
      images: [...uploadedImages, ...links]
    };

    await api("/api/leads", {
      method: "POST",
      body
    });

    m.textContent =
      "✅ Product submitted successfully! Our team will review it.";
    m.className = "msg success";

    e.target.reset();
    uploadedImages = [];
    showPreview();

    if (u) $("#name").value = u.name || "";

  } catch (err) {
    m.textContent = err.message;
    m.className = "msg error";
  }

  b.disabled = false;
  b.textContent = "Submit Product for Review";
});