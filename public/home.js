// RentLoop Homepage
// Product listing, search, filters and pagination.

let page = 1;
let timer = null;
let requestId = 0;
let loading = false;

// -------------------- LOAD PRODUCTS --------------------

async function load(reset = true) {
  if (loading && !reset) return;

  if (reset) {
    page = 1;
    requestId++;
    loading = false;

    $("#grid").innerHTML =
      '<div class="empty">Finding the best rental products for you...</div>';
  }

  const currentRequest = requestId;

  const params = new URLSearchParams({
    q: $("#q").value.trim(),
    category: $("#cat").value,
    city: $("#city").value,
    sort: $("#sort").value,
    page: String(page)
  });

  const more = $("#more");

  if (!reset) {
    loading = true;
    more.textContent = "Loading more products...";
  }

  try {
    const data = await api("/api/products?" + params);

    if (currentRequest !== requestId) return;

    const products = Array.isArray(data.items) ? data.items : [];

    const productHTML = products.map((product) => `
      <a class="card" href="/product.html?id=${encodeURIComponent(product.id)}">
        <img
          src="${esc(img(product))}"
          alt="${esc(product.title || "Rental product")}"
          loading="lazy"
        >

        <div class="b">
          <h3>${esc(product.title || "Untitled product")}</h3>

          <div class="muted">
            ${
              product.ratingCount
                ? `<span class="stars">${stars(product.ratingAvg)}</span>
                   ${esc(String(product.ratingAvg))}
                   (${esc(String(product.ratingCount))} reviews)`
                : "No ratings yet"
            }
          </div>

          <div class="muted">
            📍 ${esc(
              [product.area, product.city]
                .filter(Boolean)
                .join(", ") || "Location on request"
            )}
          </div>

          <div>
            <span class="price">
              ${money(product.rentPrice)}
              <small>/ ${esc(product.durationUnit || "")}</small>
            </span>

            <span class="strike">${money(product.actualPrice)}</span>
          </div>
        </div>
      </a>
    `).join("");

    if (reset) {
      $("#grid").innerHTML = productHTML;
    } else {
      $("#grid").insertAdjacentHTML("beforeend", productHTML);
    }

    if (!$("#grid").children.length) {
      more.textContent = "No items found. Try a different search.";
      more.classList.remove("hide");
      return;
    }

    if (page < Number(data.pages || 1)) {
      more.innerHTML = `
        <button class="btn g" id="lm" type="button">
          Load More Products
        </button>
      `;

      more.classList.remove("hide");

      $("#lm").addEventListener("click", () => {
        if (loading) return;
        page++;
        load(false);
      });

    } else {
      more.classList.add("hide");
      more.innerHTML = "";
    }

  } catch (error) {
    if (currentRequest !== requestId) return;

    if (reset) {
      $("#grid").innerHTML = `
        <div class="empty">
          Unable to load products. Please try again.
        </div>
      `;
    }

    more.innerHTML = `
      <button class="btn g" id="retryProducts" type="button">
        Try Again
      </button>
    `;

    more.classList.remove("hide");

    $("#retryProducts").addEventListener("click", () => {
      load(true);
    });

    toast(error.message);

  } finally {
    if (currentRequest === requestId) {
      loading = false;
    }
  }
}

// -------------------- LOAD FILTER OPTIONS --------------------

async function loadFilters() {
  try {
    const meta = await api("/api/products/meta");

    $("#cat").insertAdjacentHTML(
      "beforeend",
      (meta.categories || []).map(category => `
        <option value="${esc(category)}">${esc(category)}</option>
      `).join("")
    );

    $("#city").insertAdjacentHTML(
      "beforeend",
      (meta.cities || []).map(city => `
        <option value="${esc(city)}">${esc(city)}</option>
      `).join("")
    );

  } catch (error) {
    console.error("Could not load product filters:", error);
  }
}

// -------------------- SEARCH --------------------

function setupSearch() {
  $("#q").addEventListener("input", () => {
    clearTimeout(timer);

    timer = setTimeout(() => {
      load(true);
    }, 350);
  });

  ["cat", "city", "sort"].forEach((id) => {
    $("#" + id).addEventListener("change", () => {
      load(true);
    });
  });
}

// -------------------- INITIALIZE HOMEPAGE --------------------

async function initializeHome() {
  await loadFilters();
  setupSearch();
  await load(true);
}

initializeHome();