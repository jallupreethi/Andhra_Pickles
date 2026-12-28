const $ = (id) => document.getElementById(id);
let products = [], cart = [], activeCategory = "All";
const money = value => "₹" + Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const priceFor = (p, weight) => Number(weight === "250g" ? p.price_250g : weight === "500g" ? p.price_500g : p.price_1kg);

async function loadProducts() {
  try {
    const response = await fetch("/api/products");
    if (!response.ok) throw new Error("Could not load products");
    products = await response.json();
    renderFilters(); renderProducts();
  } catch (e) { $("productGrid").innerHTML = `<p>${e.message}. Please refresh the page.</p>`; }
}
function renderFilters() {
  const categories = ["All", ...new Set(products.map(p => p.category))];
  $("filters").innerHTML = categories.map(c => `<button class="filter ${activeCategory===c?"active":""}" data-category="${c}">${c}</button>`).join("");
  document.querySelectorAll(".filter").forEach(b => b.addEventListener("click", () => { activeCategory=b.dataset.category; renderFilters(); renderProducts(); }));
}
function renderProducts() {
  const visible = activeCategory === "All" ? products : products.filter(p => p.category === activeCategory);
  $("productGrid").innerHTML = visible.map(p => `<article class="product-card">
    <div class="product-art">${p.emoji || "🥣"}</div><div class="product-info"><h3>${escapeHtml(p.name)}</h3>
    <p>${escapeHtml(p.description || "")}</p><div class="product-actions">
    <select id="weight-${p.id}" aria-label="Pack size for ${escapeHtml(p.name)}"><option value="250g">250g · ${money(p.price_250g)}</option><option value="500g">500g · ${money(p.price_500g)}</option><option value="1kg">1kg · ${money(p.price_1kg)}</option></select>
    <button class="add-button" data-add="${p.id}">Add +</button></div></div></article>`).join("");
  document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => addToCart(Number(b.dataset.add), $(`weight-${b.dataset.add}`).value)));
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function addToCart(id, weight) {
  const p = products.find(x => x.id === id); if (!p) return;
  const found = cart.find(x => x.productId === id && x.weight === weight);
  if (found) found.quantity++; else cart.push({productId:id, weight, quantity:1});
  renderCart(); openCart();
}
function cartTotal() { return cart.reduce((sum, item) => { const p=products.find(x=>x.id===item.productId); return sum+(p?priceFor(p,item.weight)*item.quantity:0); },0); }
function renderCart() {
  $("cartCount").textContent = cart.reduce((n,x)=>n+x.quantity,0);
  $("cartTotal").textContent = money(cartTotal()); $("checkoutTotal").textContent = money(cartTotal());
  $("cartItems").innerHTML = cart.length ? cart.map((item,i)=>{const p=products.find(x=>x.id===item.productId);return `<div class="cart-row"><div><b>${escapeHtml(p.name)}</b><small>${item.weight} · ${money(priceFor(p,item.weight))} each</small><small>${money(priceFor(p,item.weight)*item.quantity)}</small></div><div class="qty-controls"><button data-dec="${i}">−</button><b>${item.quantity}</b><button data-inc="${i}">+</button><button data-remove="${i}" aria-label="Remove">×</button></div></div>`}).join("") : "<p>Your cart is empty.</p>";
  document.querySelectorAll("[data-inc]").forEach(b=>b.onclick=()=>{cart[+b.dataset.inc].quantity++;renderCart()});
  document.querySelectorAll("[data-dec]").forEach(b=>b.onclick=()=>{const i=+b.dataset.dec;cart[i].quantity--;if(cart[i].quantity===0)cart.splice(i,1);renderCart()});
  document.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{cart.splice(+b.dataset.remove,1);renderCart()});
}
function openCart(){ $("cartPanel").classList.add("open");$("overlay").classList.add("show"); }
function closeCart(){ $("cartPanel").classList.remove("open");$("overlay").classList.remove("show"); }
$("cartToggle").onclick=openCart;$("closeCart").onclick=closeCart;$("overlay").onclick=closeCart;
$("checkoutBtn").onclick=()=>{if(!cart.length){alert("Please add a product to your cart first.");return;}closeCart();$("checkoutModal").classList.add("show");$("formMessage").textContent="";};
$("closeCheckout").onclick=()=>$("checkoutModal").classList.remove("show");
$("checkoutForm").addEventListener("submit",async e=>{
  e.preventDefault();const form=new FormData(e.currentTarget);const button=e.currentTarget.querySelector("button[type=submit]");
  button.disabled=true;button.textContent="Placing order…";$("formMessage").textContent="";
  const payload={customerName:form.get("customerName"),phone:form.get("phone"),address:form.get("address"),notes:form.get("notes"),items:cart};
  try{
    const response=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
    const result=await response.json();if(!response.ok)throw new Error(result.error||"Order failed");
    $("formMessage").className="form-message success";
    $("formMessage").textContent=`Thank you! Your order #${result.order.id} has been placed. Total: ${money(result.order.total)}. We will contact you to confirm delivery.`;
    cart=[];renderCart();e.currentTarget.reset();
  }catch(err){$("formMessage").className="form-message";$("formMessage").textContent=err.message;}
  finally{button.disabled=false;button.textContent="Place order";}
});
$("year").textContent=new Date().getFullYear();loadProducts();
