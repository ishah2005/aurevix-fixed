
(() => {
  const $ = s => document.querySelector(s);
  const keyInput=$("#adminKeyV11");
  const login=$("#adminLoginV11");
  const shell=$("#adminShellV11");
  const ordersEl=$("#adminOrdersV11");
  const errorEl=$("#adminErrorV11");

  let adminKey=sessionStorage.getItem("aurevix_admin_key")||"";

  function money(n){ return "$"+Number(n||0).toFixed(2); }
  function esc(s){ return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m])); }
  function api(path,opts={}){
    opts.headers={...(opts.headers||{}),"x-admin-key":adminKey};
    return fetch(path,opts).then(async r=>{
      const data=await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(data.error||"Request failed");
      return data;
    });
  }

  function showDashboard(){
    login.style.display="none";
    shell.classList.add("show");
    loadAll();
  }

  async function loadStats(){
    const s=await api("/api/admin/stats");
    $("#statTotalV11").textContent=s.totalOrders;
    $("#statPendingV11").textContent=s.pending;
    $("#statPaidV11").textContent=s.paid;
    $("#statShippedV11").textContent=s.shipped;
    $("#statRevenueV11").textContent=money(s.revenue);
  }

  function orderCard(o){
    const items=o.items.map(i=>`
      <div class="admin-item-row">
        <span>${esc(i.product)} × ${i.qty}${i.lotNumber?` · Lot ${esc(i.lotNumber)}`:""}</span>
        <b>${money(i.price*i.qty*(1-i.discount))}</b>
      </div>`).join("");

    return `
    <article class="admin-order-card" data-order="${esc(o.orderNumber)}">
      <div class="admin-order-head">
        <div><small>ORDER</small><b>${esc(o.orderNumber)}</b></div>
        <div><small>CUSTOMER</small><b>${esc(o.customer.firstName)} ${esc(o.customer.lastName)}</b></div>
        <div><small>TOTAL</small><b>${money(o.total)}</b></div>
        <div><small>STATUS</small><span class="status-pill-v11 status-${esc(o.status)}">${esc(o.status)}</span></div>
        <button class="admin-order-toggle">⌄</button>
      </div>
      <div class="admin-order-body">
        <div class="admin-order-grid">
          <section class="admin-section">
            <h3>Customer</h3>
            <div class="admin-kv">
              <div><span>Email</span><b>${esc(o.customer.email)}</b></div>
              <div><span>Phone</span><b>${esc(o.customer.phone||"—")}</b></div>
              <div><span>Ship to</span><b>${esc(o.customer.address1)}${o.customer.address2?`, ${esc(o.customer.address2)}`:""}<br>${esc(o.customer.city)}, ${esc(o.customer.state)} ${esc(o.customer.zip)}</b></div>
            </div>
          </section>
          <section class="admin-section">
            <h3>Payment</h3>
            <div class="admin-kv">
              <div><span>Method</span><b>${esc(o.paymentMethod||"—")}</b></div>
              <div><span>Reference</span><b>${esc(o.paymentReference||"—")}</b></div>
              <div><span>Payment status</span><b>${esc(o.paymentStatus)}</b></div>
              <div><span>Submitted</span><b>${o.paymentReferenceSubmittedAt?new Date(o.paymentReferenceSubmittedAt).toLocaleString():"—"}</b></div>
            </div>
          </section>
          <section class="admin-section">
            <h3>Totals</h3>
            <div class="admin-kv">
              <div><span>Cart</span><b>${money(o.merchandise)}</b></div>
              <div><span>Discount</span><b>−${money(o.savings)}</b></div>
              <div><span>Shipping</span><b>${o.shipping===0?"FREE":money(o.shipping)}</b></div>
              <div><span>Total</span><b>${money(o.total)}</b></div>
            </div>
          </section>
        </div>

        <section class="admin-section" style="margin-top:16px">
          <h3>Items</h3>
          <div class="admin-items-list">${items}</div>
        </section>

        <div class="admin-actions-v11">
          ${o.status==="PAYMENT_SUBMITTED"||o.status==="PENDING_PAYMENT"?`<button class="verify" data-action="verify">Mark payment verified</button>`:""}
          ${o.status==="PAID"?`<button class="packing" data-action="packing">Move to packing</button>`:""}
          ${!["SHIPPED","CANCELLED"].includes(o.status)?`<button class="cancel" data-action="cancel">Cancel order</button>`:""}
        </div>

        ${["PAID","PACKING"].includes(o.status)?`
        <div class="tracking-entry">
          <select data-carrier><option>USPS</option><option>UPS</option><option>FedEx</option></select>
          <input data-tracking placeholder="Tracking number">
          <input data-lot placeholder="Optional lot override (future)">
          <button data-action="ship">Mark shipped</button>
        </div>`:""}

        ${o.fulfillment?.trackingUrl?`
          <div style="margin-top:12px;font-size:9px">
            Tracking: <a href="${esc(o.fulfillment.trackingUrl)}" target="_blank">${esc(o.fulfillment.trackingNumber)}</a>
          </div>`:""}
      </div>
    </article>`;
  }

  async function loadOrders(){
    const q=encodeURIComponent($("#adminSearchV11").value.trim());
    const status=encodeURIComponent($("#adminStatusV11").value);
    const data=await api(`/api/admin/orders?q=${q}&status=${status}`);
    ordersEl.innerHTML=data.orders.length?data.orders.map(orderCard).join(""):'<div class="admin-empty-v11">No matching orders.</div>';

    ordersEl.querySelectorAll(".admin-order-card").forEach(card=>{
      card.querySelector(".admin-order-toggle").onclick=()=>card.classList.toggle("open");
      card.querySelectorAll("[data-action]").forEach(btn=>{
        btn.onclick=async()=>{
          const order=card.dataset.order;
          const action=btn.dataset.action;
          try{
            if(action==="verify"){
              await api(`/api/admin/orders/${encodeURIComponent(order)}/verify-payment`,{method:"POST"});
            }else if(action==="packing"){
              await api(`/api/admin/orders/${encodeURIComponent(order)}/status`,{
                method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"PACKING"})
              });
            }else if(action==="cancel"){
              if(!confirm("Cancel this order?")) return;
              await api(`/api/admin/orders/${encodeURIComponent(order)}/status`,{
                method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:"CANCELLED"})
              });
            }else if(action==="ship"){
              const carrier=card.querySelector("[data-carrier]").value;
              const trackingNumber=card.querySelector("[data-tracking]").value.trim();
              if(!trackingNumber){ alert("Enter tracking number."); return; }
              await api(`/api/admin/orders/${encodeURIComponent(order)}/tracking`,{
                method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({carrier,trackingNumber})
              });
            }
            await loadAll();
          }catch(e){ errorEl.textContent=e.message; }
        };
      });
    });
  }

  async function loadAll(){
    errorEl.textContent="";
    try{ await Promise.all([loadStats(),loadOrders()]); }
    catch(e){
      errorEl.textContent=e.message;
      if(e.message==="Unauthorized"){
        sessionStorage.removeItem("aurevix_admin_key");
        shell.classList.remove("show");
        login.style.display="block";
      }
    }
  }

  $("#adminLoginBtnV11").onclick=async()=>{
    adminKey=keyInput.value.trim();
    if(!adminKey){ $("#adminLoginStatusV11").textContent="Enter your admin key."; return; }
    sessionStorage.setItem("aurevix_admin_key",adminKey);
    try{
      await api("/api/admin/stats");
      showDashboard();
    }catch(e){
      $("#adminLoginStatusV11").textContent="Invalid admin key or server unavailable.";
    }
  };

  $("#adminRefreshV11").onclick=loadAll;
  $("#adminSearchV11").addEventListener("input",()=>{ clearTimeout(window.__avxSearch); window.__avxSearch=setTimeout(loadOrders,220); });
  $("#adminStatusV11").onchange=loadOrders;

  if(adminKey) showDashboard();
})();
