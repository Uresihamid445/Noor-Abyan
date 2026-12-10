const sb = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

const loginBox = document.getElementById("loginBox");
const adminBox = document.getElementById("adminBox");

async function showAdmin(session) {
  loginBox.hidden = !!session;
  adminBox.hidden = !session;
  if (session) await loadList();
}

document.getElementById("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const { data, error } = await sb.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
  document.getElementById("loginNotice").textContent = error ? "Wrong email or password." : "";
  if (data?.session) showAdmin(data.session);
});

document.getElementById("logout").onclick = async () => { await sb.auth.signOut(); showAdmin(null); };
document.getElementById("newBtn").onclick = () => { const f = document.getElementById("newForm"); f.hidden = !f.hidden; };

document.getElementById("newForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  const row = {
    name: f.get("name"),
    brand: f.get("brand") || null,
    size_ml: f.get("size_ml") ? parseInt(f.get("size_ml"), 10) : null,
    price: parseInt(f.get("price"), 10),
    image_url: f.get("image_url") || null,
    description: f.get("description") || null,
    in_stock: f.get("in_stock") === "on",
  };
  const { error } = await sb.from("products").insert(row);
  if (error) return alert("Could not save: " + error.message);
  e.target.reset();
  e.target.hidden = true;
  loadList();
});

async function loadList() {
  const { data, error } = await sb.from("products").select("*").order("name");
  if (error) return alert("Could not load: " + error.message);
  document.getElementById("list").innerHTML = data.map(p => `
    <div class="admin-row" data-id="${p.id}">
      <div class="two">
        <input data-field="name" value="${esc(p.name)}">
        <input data-field="brand" value="${esc(p.brand)}">
      </div>
      <div class="two">
        <input data-field="price" type="number" min="0" value="${p.price}" aria-label="Price (KES)">
        <input data-field="size_ml" type="number" min="0" value="${p.size_ml ?? ""}" aria-label="Size (ml)">
      </div>
      <textarea data-field="description" rows="2">${esc(p.description)}</textarea>
      <input data-field="image_url" value="${esc(p.image_url)}" placeholder="Image URL">
      <label><input type="checkbox" data-field="in_stock" ${p.in_stock ? "checked" : ""}> In stock</label>
      <div style="display:flex;gap:8px">
        <button onclick="saveRow(${p.id}, this)">Save</button>
        <button class="ghost" onclick="deleteRow(${p.id})">Delete</button>
      </div>
    </div>`).join("") || "<p>No perfumes yet.</p>";
}

async function saveRow(id, btn) {
  const box = btn.closest(".admin-row");
  const get = name => box.querySelector(`[data-field="${name}"]`);
  const row = {
    name: get("name").value,
    brand: get("brand").value || null,
    price: parseInt(get("price").value, 10),
    size_ml: get("size_ml").value ? parseInt(get("size_ml").value, 10) : null,
    description: get("description").value || null,
    image_url: get("image_url").value || null,
    in_stock: get("in_stock").checked,
  };
  const { error } = await sb.from("products").update(row).eq("id", id);
  if (error) return alert("Could not save: " + error.message);
  btn.textContent = "Saved";
  setTimeout(() => (btn.textContent = "Save"), 1200);
}

async function deleteRow(id) {
  if (!confirm("Delete this perfume?")) return;
  const { error } = await sb.from("products").delete().eq("id", id);
  if (error) return alert("Could not delete: " + error.message);
  loadList();
}

sb.auth.getSession().then(({ data }) => showAdmin(data.session));
