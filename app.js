const sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
const fmt = n => Number(n).toLocaleString("en-KE");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

let products = [];
let cart = JSON.parse(localStorage.getItem("cart") || "[]"); // [{id, qty}]

function saveCart() { localStorage.setItem("cart", JSON.stringify(cart)); renderCart(); }

function renderProducts(list) {
  const el = document.getElementById("products");
  el.innerHTML = list.map(p => `
    <article class="card">
      ${p.image_url ? `<img src="${esc(p.image_url)}" alt="${esc(p.name)}" loading="lazy">` : ""}
      <strong>${esc(p.name)}</strong>
      <span class="meta">${esc(p.brand || "")}${p.size_ml ? " · " + p.size_ml + " ml" : ""}</span>
      <span class="price">KES ${fmt(p.price)}</span>
      <span class="meta">${esc(p.description || "")}</span>
      <button onclick="addToCart(${p.id})">Add to cart</button>
    </article>`).join("");
  document.getElementById("status").textContent = list.length ? "" : "No perfumes found.";
}

function renderCart() {
  const items = cart.map(c => ({ ...c, p: products.find(x => x.id === c.id) })).filter(c => c.p);
  document.getElementById("cartItems").innerHTML = items.map(c => `
    <div class="cart-item">
      <span>${esc(c.p.name)}<br><span class="meta">KES ${fmt(c.p.price)}</span></span>
      <span>
        <input type="number" min="1" value="${c.qty}" onchange="setQty(${c.id}, this.value)">
        <button class="ghost" onclick="removeFromCart(${c.id})">Remove</button>
      </span>
    </div>`).join("") || "<p class='meta'>Your cart is empty.</p>";
  const total = items.reduce((s, c) => s + c.p.price * c.qty, 0);
  document.getElementById("cartTotal").textContent = fmt(total);
  document.getElementById("cartCount").textContent = items.reduce((s, c) => s + c.qty, 0);
}

function addToCart(id) {
  const line = cart.find(c => c.id === id);
  line ? line.qty++ : cart.push({ id, qty: 1 });
  saveCart();
}
function setQty(id, qty) {
  const q = Math.max(1, parseInt(qty, 10) || 1);
  const line = cart.find(c => c.id === id);
  if (line) line.qty = q;
  saveCart();
}
function removeFromCart(id) { cart = cart.filter(c => c.id !== id); saveCart(); }

// Builds the WhatsApp message with the customer's details and the order
document.getElementById("checkoutForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const items = cart.map(c => ({ ...c, p: products.find(x => x.id === c.id) })).filter(c => c.p);
  const notice = document.getElementById("checkoutNotice");
  if (!items.length) { notice.textContent = "Your cart is empty."; return; }

  const lines = items.map(c => `- ${c.p.name} x${c.qty} = KES ${fmt(c.p.price * c.qty)}`);
  const total = items.reduce((s, c) => s + c.p.price * c.qty, 0);
  const msg = [
    `New order from ${window.BUSINESS_NAME} website`,
    "",
    ...lines,
    "",
    `Total: KES ${fmt(total)}`,
    "",
    `Name: ${f.get("name")}`,
    `Phone: ${f.get("phone")}`,
    `Delivery: ${f.get("location")}`,
    f.get("note") ? `Note: ${f.get("note")}` : null,
  ].filter(x => x !== null).join("\n");

  window.open(`https://wa.me/${window.WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, "_blank");
  notice.textContent = "";
});

document.getElementById("search").addEventListener("input", e => {
  const q = e.target.value.toLowerCase();
  renderProducts(products.filter(p => (p.name + " " + (p.brand || "") + " " + (p.description || "")).toLowerCase().includes(q)));
});
document.getElementById("cartBtn").onclick = () => document.getElementById("cartPanel").classList.add("open");
document.getElementById("closeCart").onclick = () => document.getElementById("cartPanel").classList.remove("open");

async function init() {
  document.getElementById("brand").textContent = window.BUSINESS_NAME;
  document.getElementById("businessInfo").innerHTML = `${esc(window.BUSINESS_NAME)} · ${esc(window.BUSINESS_ADDRESS)} · ${esc(window.BUSINESS_PHONE)} · ${esc(window.BUSINESS_EMAIL)}`;
  const { data, error } = await sb.from("products").select("*").eq("in_stock", true).order("name");
  if (error) { document.getElementById("status").textContent = "Could not load products. Please refresh."; console.error(error); return; }
  products = data;
  renderProducts(products);
  renderCart();
}
init();
