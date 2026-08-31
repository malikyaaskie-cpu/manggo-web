/* ==========================================================================
   MANGO SAGO — SCRIPT.JS
   Struktur file ini:
   1. Konfigurasi (nomor WhatsApp toko, dsb)
   2. Data produk
   3. State aplikasi & LocalStorage
   4. Util (format rupiah, toast, dsb)
   5. Render produk (+ search & filter)
   6. Sistem keranjang (tambah, kurang, hapus, hitung total)
   7. Cart drawer (buka/tutup)
   8. Checkout (validasi form + ringkasan pesanan)
   9. Konfirmasi & generate pesan WhatsApp
   10. Navbar, back-to-top, loader (UI kecil lainnya)

   Catatan untuk pengembangan lanjutan (PHP + MySQL):
   - Array `PRODUCTS` di bawah ini nantinya bisa diganti dengan hasil query
     "SELECT * FROM products" yang di-fetch lewat API/AJAX.
   - Struktur objek keranjang (id, name, price, qty) sudah dibuat semirip
     mungkin dengan struktur tabel `order_items` pada database relasional,
     supaya mudah dipetakan saat migrasi.
   - Fungsi `buildWhatsAppMessage()` bisa diganti/didampingi endpoint PHP
     yang menyimpan pesanan ke tabel `orders` sebelum redirect ke WhatsApp.
   ========================================================================== */

/* ---------- 1. KONFIGURASI ---------- */
// Ganti nomor ini dengan nomor WhatsApp toko (format internasional, tanpa "+" atau "0" di depan).
// Contoh: 08123456789 -> 6281234567890
const STORE_CONFIG = {
  whatsappNumber: "6285717428246",
  storeName: "Mango Sago"
};

/* ---------- 2. DATA PRODUK ---------- */
// category dipakai untuk filter: "regular" | "premium"
const PRODUCTS = [
  {
    id: "mango-original",
    name: "Mango Sago Original",
    desc: "Mango sago klasik dengan sago lembut dan saus mangga segar.",
    price: 10000,
    size: "Regular",
    category: "regular",
    tag: "Best Seller",
    accent: "#FFA000"
  },
  {
    id: "mango-large",
    name: "Mango Sago Large",
    desc: "Porsi lebih besar untuk kamu yang mau puas menikmati mangga.",
    price: 15000,
    size: "Large",
    category: "regular",
    tag: "Porsi Besar",
    accent: "#FB8500"
  },
  {
    id: "mango-cheese",
    name: "Mango Sago Cheese",
    desc: "Mango sago dengan tambahan cheese cream yang gurih dan creamy.",
    price: 13000,
    size: "Regular",
    category: "premium",
    tag: "Favorit",
    accent: "#FFC24B"
  },
  {
    id: "mango-special",
    name: "Mango Sago Special",
    desc: "Porsi spesial dengan topping tambahan untuk pengalaman terbaik.",
    price: 18000,
    size: "Special",
    category: "premium",
    tag: "Premium",
    accent: "#7CB342"
  }
];

/* ---------- 3. STATE APLIKASI & LOCALSTORAGE ---------- */
const CART_STORAGE_KEY = "mangoSagoCart";

// State keranjang disimpan sebagai object: { [productId]: qty }
// Ini dibaca dari LocalStorage saat halaman dimuat, sehingga isi keranjang
// tidak hilang ketika pelanggan me-refresh halaman.
let cart = loadCartFromStorage();
let activeFilter = "all";
let searchQuery = "";

function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    // Jika data korup / localStorage tidak tersedia, mulai dari keranjang kosong.
    console.warn("Gagal membaca keranjang dari LocalStorage:", e);
    return {};
  }
}

function saveCartToStorage() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  } catch (e) {
    console.warn("Gagal menyimpan keranjang ke LocalStorage:", e);
  }
}

/* ---------- 4. UTIL ---------- */
// Format angka menjadi Rupiah, misal 15000 -> "Rp15.000"
function formatRupiah(number) {
  return "Rp" + number.toLocaleString("id-ID");
}

function getProductById(id) {
  return PRODUCTS.find((p) => p.id === id);
}

// Menghitung total qty di keranjang (untuk badge navbar)
function getCartCount() {
  return Object.values(cart).reduce((sum, qty) => sum + qty, 0);
}

// Menghitung total harga keranjang
function getCartTotal() {
  return Object.entries(cart).reduce((sum, [id, qty]) => {
    const product = getProductById(id);
    return product ? sum + product.price * qty : sum;
  }, 0);
}

let toastTimeout = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove("show"), 2200);
}

// Ikon mangkuk mango sago kecil untuk kartu produk / item keranjang,
// warnanya menyesuaikan "accent" tiap produk supaya tetap variatif.
function bowlIconSVG(accent, size) {
  return `
  <svg viewBox="0 0 100 100" width="${size}" height="${size}">
    <path d="M20 46c0-4 3-7 7-7h46c4 0 7 3 7 7 0 18-14 32-30 32S20 64 20 46z" fill="#FFFFFF"/>
    <path d="M24 45c0-11 12-19 26-19s26 8 26 19c0 2-2 4-4 4-11 2-33 2-44 0-2 0-4-2-4-4z" fill="${accent}"/>
    <circle cx="38" cy="40" r="4.2" fill="#FFF8E7"/>
    <circle cx="50" cy="36" r="5" fill="#FFF8E7"/>
    <circle cx="62" cy="41" r="4" fill="#FFF8E7"/>
  </svg>`;
}

/* ---------- 5. RENDER PRODUK (+ SEARCH & FILTER) ---------- */
function renderProducts() {
  const grid = document.getElementById("productGrid");
  const emptyState = document.getElementById("productEmpty");

  const filtered = PRODUCTS.filter((p) => {
    const matchesFilter = activeFilter === "all" || p.category === activeFilter;
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  grid.innerHTML = "";

  if (filtered.length === 0) {
    emptyState.hidden = false;
    return;
  }
  emptyState.hidden = true;

  filtered.forEach((product) => {
    const card = document.createElement("article");
    card.className = "product-card";
    card.innerHTML = `
      <div class="product-card__media">
        <span class="product-card__tag">${product.tag}</span>
        ${bowlIconSVG(product.accent, 96)}
      </div>
      <h3 class="product-card__name">${product.name}</h3>
      <p class="product-card__desc">${product.desc}</p>
      <div class="product-card__bottom">
        <span class="product-card__price">${formatRupiah(product.price)}</span>
        <button class="product-card__add" data-id="${product.id}">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          <span>Keranjang</span>
        </button>
      </div>
    `;
    grid.appendChild(card);
  });

  // Pasang event listener tombol "+ Keranjang" setelah render
  grid.querySelectorAll(".product-card__add").forEach((btn) => {
    btn.addEventListener("click", () => addToCart(btn.dataset.id));
  });
}

/* ---------- 6. SISTEM KERANJANG ---------- */
function addToCart(productId) {
  cart[productId] = (cart[productId] || 0) + 1;
  saveCartToStorage();
  updateCartUI();

  const product = getProductById(productId);
  showToast(`${product.name} ditambahkan ke keranjang 🥭`);

  const badge = document.getElementById("cartBadge");
  badge.classList.remove("bump");
  void badge.offsetWidth; // reset animasi
  badge.classList.add("bump");
}

function changeQty(productId, delta) {
  if (!cart[productId]) return;
  cart[productId] += delta;
  if (cart[productId] <= 0) {
    delete cart[productId];
  }
  saveCartToStorage();
  updateCartUI();
}

function removeFromCart(productId) {
  delete cart[productId];
  saveCartToStorage();
  updateCartUI();
}

function clearCart() {
  cart = {};
  saveCartToStorage();
  updateCartUI();
}

// Merender ulang badge navbar, isi cart drawer, dan total harga.
// Dipanggil setiap kali isi keranjang berubah.
function updateCartUI() {
  const count = getCartCount();
  document.getElementById("cartBadge").textContent = count;

  const body = document.getElementById("cartBody");
  const footer = document.getElementById("cartFooter");
  const entries = Object.entries(cart);

  if (entries.length === 0) {
    body.innerHTML = `
      <div class="cart-empty">
        <svg width="52" height="52" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#FFF8E7"/><path d="M28 55c0-5 4-9 9-9h26c5 0 9 4 9 9 0 12-10 22-22 22s-22-10-22-22z" fill="#FFB703"/></svg>
        <span>Keranjangmu masih kosong 🥭</span>
        <p>Yuk pilih Mango Sago favoritmu di menu.</p>
      </div>`;
    footer.style.display = "none";
    return;
  }

  footer.style.display = "block";
  body.innerHTML = entries.map(([id, qty]) => {
    const product = getProductById(id);
    if (!product) return "";
    const subtotal = product.price * qty;
    return `
      <div class="cart-item" data-id="${id}">
        <div class="cart-item__media">${bowlIconSVG(product.accent, 40)}</div>
        <div>
          <div class="cart-item__name">${product.name}</div>
          <div class="cart-item__price">${formatRupiah(product.price)} / porsi</div>
          <div class="cart-item__qty">
            <button class="qty-btn" data-action="dec" data-id="${id}" aria-label="Kurangi jumlah">−</button>
            <span class="qty-val">${qty}</span>
            <button class="qty-btn" data-action="inc" data-id="${id}" aria-label="Tambah jumlah">+</button>
          </div>
        </div>
        <div class="cart-item__right">
          <span class="cart-item__subtotal">${formatRupiah(subtotal)}</span>
          <button class="cart-item__remove" data-action="remove" data-id="${id}">Hapus</button>
        </div>
      </div>`;
  }).join("");

  document.getElementById("cartTotal").textContent = formatRupiah(getCartTotal());

  // Pasang event listener untuk tombol qty & hapus
  body.querySelectorAll("[data-action]").forEach((btn) => {
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    btn.addEventListener("click", () => {
      if (action === "inc") changeQty(id, 1);
      if (action === "dec") changeQty(id, -1);
      if (action === "remove") removeFromCart(id);
    });
  });
}

/* ---------- 7. CART DRAWER ---------- */
const overlay = document.getElementById("overlay");
const cartDrawer = document.getElementById("cartDrawer");

function openCart() {
  cartDrawer.classList.add("open");
  overlay.classList.add("show");
  cartDrawer.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
}
function closeCart() {
  cartDrawer.classList.remove("open");
  overlay.classList.remove("show");
  cartDrawer.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

document.getElementById("cartToggle").addEventListener("click", openCart);
document.getElementById("closeCart").addEventListener("click", closeCart);
overlay.addEventListener("click", () => {
  closeCart();
  closeCheckoutModal();
  closeConfirmModal();
});

/* ---------- 8. CHECKOUT (VALIDASI + RINGKASAN) ---------- */
const checkoutModal = document.getElementById("checkoutModal");
const confirmModal = document.getElementById("confirmModal");

function openCheckoutModal() {
  if (getCartCount() === 0) {
    showToast("Keranjangmu masih kosong 🥭");
    return;
  }
  renderOrderSummary("orderSummary");
  checkoutModal.classList.add("open");
  checkoutModal.setAttribute("aria-hidden", "false");
}
function closeCheckoutModal() {
  checkoutModal.classList.remove("open");
  checkoutModal.setAttribute("aria-hidden", "true");
}

function openConfirmModal() {
  renderOrderSummary("confirmSummary");
  confirmModal.classList.add("open");
  confirmModal.setAttribute("aria-hidden", "false");
}
function closeConfirmModal() {
  confirmModal.classList.remove("open");
  confirmModal.setAttribute("aria-hidden", "true");
}

// Menampilkan ringkasan pesanan (dipakai di modal checkout & modal konfirmasi)
function renderOrderSummary(targetId) {
  const target = document.getElementById(targetId);
  const rows = Object.entries(cart).map(([id, qty]) => {
    const product = getProductById(id);
    if (!product) return "";
    return `<div class="order-summary__row">
      <span>${product.name} x${qty}</span>
      <span>${formatRupiah(product.price * qty)}</span>
    </div>`;
  }).join("");

  target.innerHTML = `
    ${rows}
    <div class="order-summary__total">
      <span>Total</span>
      <span>${formatRupiah(getCartTotal())}</span>
    </div>`;
}

document.getElementById("checkoutBtn").addEventListener("click", () => {
  closeCart();
  openCheckoutModal();
});
document.getElementById("closeCheckout").addEventListener("click", closeCheckoutModal);
document.getElementById("closeConfirm").addEventListener("click", closeConfirmModal);
document.getElementById("confirmBack").addEventListener("click", () => {
  closeConfirmModal();
  checkoutModal.classList.add("open");
  checkoutModal.setAttribute("aria-hidden", "false");
});

// Tampilkan/sembunyikan field alamat sesuai metode pengambilan
document.querySelectorAll('input[name="pickupMethod"]').forEach((radio) => {
  radio.addEventListener("change", (e) => {
    const addressField = document.getElementById("addressField");
    const addressInput = document.getElementById("custAddress");
    if (e.target.value === "Ambil di tempat") {
      addressField.querySelector("label").textContent = "Lokasi Pengambilan (opsional)";
      addressInput.removeAttribute("required");
    } else {
      addressField.querySelector("label").textContent = "Alamat Pengantaran";
      addressInput.setAttribute("required", "required");
    }
  });
});

// Validasi form checkout secara sederhana sebelum lanjut ke konfirmasi
function validateCheckoutForm() {
  let isValid = true;
  const name = document.getElementById("custName").value.trim();
  const phone = document.getElementById("custPhone").value.trim();
  const pickupMethod = document.querySelector('input[name="pickupMethod"]:checked').value;
  const address = document.getElementById("custAddress").value.trim();

  const errName = document.getElementById("err-custName");
  const errPhone = document.getElementById("err-custPhone");
  const errAddress = document.getElementById("err-custAddress");
  errName.textContent = "";
  errPhone.textContent = "";
  errAddress.textContent = "";

  if (name.length < 2) {
    errName.textContent = "Nama wajib diisi (minimal 2 karakter).";
    isValid = false;
  }

  const phoneDigits = phone.replace(/\D/g, "");
  if (phoneDigits.length < 9) {
    errPhone.textContent = "Nomor WhatsApp tidak valid.";
    isValid = false;
  }

  if (pickupMethod === "Diantar" && address.length < 5) {
    errAddress.textContent = "Alamat pengantaran wajib diisi.";
    isValid = false;
  }

  return isValid;
}

document.getElementById("checkoutForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!validateCheckoutForm()) return;
  closeCheckoutModal();
  openConfirmModal();
});

/* ---------- 9. KONFIRMASI & GENERATE PESAN WHATSAPP ---------- */
// Menyusun teks pesan WhatsApp otomatis berdasarkan isi keranjang + data checkout.
function buildWhatsAppMessage() {
  const name = document.getElementById("custName").value.trim();
  const phone = document.getElementById("custPhone").value.trim();
  const pickupMethod = document.querySelector('input[name="pickupMethod"]:checked').value;
  const address = document.getElementById("custAddress").value.trim() || "-";
  const note = document.getElementById("custNote").value.trim() || "-";

  const itemLines = Object.entries(cart).map(([id, qty]) => {
    const product = getProductById(id);
    return `- ${product.name} x${qty} = ${formatRupiah(product.price * qty)}`;
  }).join("\n");

  const total = formatRupiah(getCartTotal());

  return (
    `Halo, saya ingin memesan Mango Sago 🥭\n\n` +
    `Detail Pesanan:\n${itemLines}\n\n` +
    `Total: ${total}\n\n` +
    `Nama: ${name}\n` +
    `No. WhatsApp: ${phone}\n` +
    `Pengambilan: ${pickupMethod}\n` +
    `Alamat: ${address}\n` +
    `Catatan: ${note}\n\n` +
    `Mohon dikonfirmasi ya. Terima kasih!`
  );
}

document.getElementById("confirmSend").addEventListener("click", () => {
  const message = buildWhatsAppMessage();
  const url = `https://wa.me/${STORE_CONFIG.whatsappNumber}?text=${encodeURIComponent(message)}`;
  window.open(url, "_blank");

  // Kosongkan keranjang setelah diarahkan ke WhatsApp
  clearCart();
  closeConfirmModal();
  document.getElementById("checkoutForm").reset();
  showToast("Pesanan dikirim! Silakan kirim pesan di WhatsApp 💬");
});

/* ---------- 10. NAVBAR, BACK-TO-TOP, LOADER ---------- */
// Burger menu mobile
const burgerBtn = document.getElementById("burgerBtn");
const navLinks = document.getElementById("navLinks");
burgerBtn.addEventListener("click", () => {
  burgerBtn.classList.toggle("open");
  navLinks.classList.toggle("open");
});
navLinks.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    burgerBtn.classList.remove("open");
    navLinks.classList.remove("open");
  });
});

// Search & filter menu
document.getElementById("searchInput").addEventListener("input", (e) => {
  searchQuery = e.target.value;
  renderProducts();
});
document.getElementById("filterChips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  document.querySelectorAll(".chip").forEach((c) => c.classList.remove("chip--active"));
  chip.classList.add("chip--active");
  activeFilter = chip.dataset.filter;
  renderProducts();
});

// Tombol kembali ke atas: muncul setelah scroll melewati satu layar
const backToTop = document.getElementById("backToTop");
window.addEventListener("scroll", () => {
  backToTop.classList.toggle("show", window.scrollY > window.innerHeight * 0.6);
});
backToTop.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// Loading state sederhana saat halaman pertama kali dibuka
window.addEventListener("load", () => {
  const loader = document.getElementById("pageLoader");
  setTimeout(() => loader.classList.add("hide"), 350);
});

/* ---------- INISIALISASI ---------- */
document.getElementById("year").textContent = new Date().getFullYear();
document.getElementById("footerWa").textContent = STORE_CONFIG.whatsappNumber.replace(
  /^62/,
  "0"
);
renderProducts();
updateCartUI();
