// RentLoop - Owner Product Submission
// Automatic image compression before upload

(async () => {
  const { contactPhone } = await api("/api/config")
    .catch(() => ({ contactPhone: "" }));

  const d = (contactPhone || "").replace(/\D/g, "");

  $("#ph").textContent = contactPhone || "";
  $("#call").href = "tel:" + contactPhone;

  $("#wa").href =
    `https://wa.me/${d.length === 10 ? "91" + d : d}` +
    `?text=${encodeURIComponent(
      "Hi, I want to rent out my product through RentLoop."
    )}`;

  if (!contactPhone) {
    $("#call").classList.add("hide");
    $("#wa").classList.add("hide");
  }
})();

const u = user();

if (u) {
  $("#name").value = u.name || "";
}

let uploadedImages = [];

const MAX_IMAGES = 5;
const MAX_ORIGINAL_SIZE = 10 * 1024 * 1024;
const MAX_COMPRESSED_SIZE = 1.4 * 1024 * 1024;

// DISPLAY MESSAGE
function showMessage(message, success = false) {
  const m = $("#msg");

  m.textContent = message;
  m.className = "msg " + (success ? "success" : "error");
}

// COMPRESS IMAGE
async function compressImage(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image.");
  }

  if (file.size > MAX_ORIGINAL_SIZE) {
    throw new Error(
      `${file.name} exceeds 10 MB. Please select a smaller image.`
    );
  }

  let bitmap;

  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`Unable to read ${file.name}.`);
  }

  let width = bitmap.width;
  let height = bitmap.height;

  const MAX_DIMENSION = 1600;

  // Resize large images
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const scale = Math.min(
      MAX_DIMENSION / width,
      MAX_DIMENSION / height
    );

    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  let result = null;

  // Try progressively lower quality if required
  for (let attempt = 0; attempt < 6; attempt++) {
    canvas.width = width;
    canvas.height = height;

    // White background for transparent PNG images
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    ctx.drawImage(bitmap, 0, 0, width, height);

    const quality = 0.85 - attempt * 0.08;

    result = await new Promise((resolve) => {
      canvas.toBlob(
        blob => resolve(blob),
        "image/jpeg",
        quality
      );
    });

    if (result && result.size <= MAX_COMPRESSED_SIZE) {
      break;
    }

    // Reduce dimensions if still too large
    width = Math.round(width * 0.85);
    height = Math.round(height * 0.85);
  }

  bitmap.close();
  canvas.width = 0;
  canvas.height = 0;

  if (!result || result.size > MAX_COMPRESSED_SIZE) {
    throw new Error(
      `Unable to compress ${file.name} below 1.4 MB.`
    );
  }

  return await new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(
      new Error("Unable to process image.")
    );

    reader.readAsDataURL(result);
  });
}

// READ AND COMPRESS SELECTED IMAGES
async function readImages(files) {
  const selected = Array.from(files);

  if (uploadedImages.length + selected.length > MAX_IMAGES) {
    showMessage("Maximum 5 images allowed.");
    return;
  }

  for (const file of selected) {
    try {
      showMessage(`Compressing ${file.name}...`, true);

      const compressed = await compressImage(file);

      uploadedImages.push(compressed);

      showPreview();

    } catch (err) {
      showMessage(err.message);
    }
  }

  if (selected.length && uploadedImages.length) {
    showMessage(
      "Images ready! You can submit your product.",
      true
    );
  }
}

// CAMERA INPUT
$("#cameraFiles").addEventListener("change", async e => {
  await readImages(e.target.files);
  e.target.value = "";
});

// GALLERY INPUT
$("#fileImages").addEventListener("change", async e => {
  await readImages(e.target.files);
  e.target.value = "";
});

// IMAGE PREVIEW
function showPreview() {
  $("#preview").innerHTML = uploadedImages.map((src, index) => `
    <div>
      <img
        src="${src}"
        alt="Product photo"
        style="width:100px;height:100px;object-fit:cover;border-radius:8px"
      >

      <button
        type="button"
        class="btn sm red"
        data-remove-image="${index}">
        Remove
      </button>
    </div>
  `).join("");
}

// REMOVE IMAGE
$("#preview").addEventListener("click", e => {
  const btn = e.target.closest("[data-remove-image]");

  if (!btn) return;

  uploadedImages.splice(
    Number(btn.dataset.removeImage),
    1
  );

  showPreview();
});

// SUBMIT PRODUCT
$("#f").addEventListener("submit", async e => {
  e.preventDefault();

  const m = $("#msg");
  const b = $("#go");

  const links = $("#imageLinks").value
    .split(/\r?\n/)
    .map(x => x.trim())
    .filter(Boolean);

  if (uploadedImages.length + links.length > MAX_IMAGES) {
    showMessage("Maximum 5 images allowed.");
    return;
  }

  if (links.some(x => !/^https:\/\//i.test(x))) {
    showMessage("Image links must start with https://");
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

    showMessage(
      "✅ Product submitted successfully! Our team will review it.",
      true
    );

    e.target.reset();

    uploadedImages = [];
    showPreview();

    if (u) {
      $("#name").value = u.name || "";
    }

  } catch (err) {
    showMessage(err.message);
  }

  b.disabled = false;
  b.textContent = "Submit Product for Review";
});