
(function(){
  const CART_KEY="aurevix_cart_v8";
  const LAST_ORDER_KEY="aurevix_last_order";

  const PRODUCTS={
    "GHK-Cu 100 mg":{price:49.99,eligible:true},
    "Benzyl Alcohol Water 3 mL":{price:5.99,eligible:true},
    "Benzyl Alcohol Water 10 mL":{price:14.99,eligible:true}
  };

  function money(n){ return "$"+Number(n||0).toFixed(2); }
  function loadCart(){
    try{
      const c=JSON.parse(localStorage.getItem(CART_KEY)||"[]");
      return Array.isArray(c)?c:[];
    }catch(e){ return []; }
  }
  function saveCart(c){ localStorage.setItem(CART_KEY,JSON.stringify(c)); refreshCartUI(); }
  function rate(q){ return q>=5?.10:q>=3?.05:0; }
  function lineGross(i){ return i.price*i.qty; }
  function lineDiscount(i){ return lineGross(i)*rate(i.qty); }
  function merchandise(c){ return c.reduce((s,i)=>s+lineGross(i),0); }
  function savings(c){ return c.reduce((s,i)=>s+lineDiscount(i),0); }
  function subtotal(c){ return merchandise(c)-savings(c); }
  function shipping(c){ return c.length?(subtotal(c)>=99?0:5.99):0; }
  function total(c){ return subtotal(c)+shipping(c); }
  function cartCount(c){ return c.reduce((s,i)=>s+i.qty,0); }

  function addItem(product,price,qty){
    const cart=loadCart();
    const found=cart.find(i=>i.product===product);
    if(found) found.qty+=qty;
    else cart.push({product,price:Number(price),qty:Number(qty)});
    saveCart(cart);
    openCart();
  }
  function setQty(product,qty){
    let cart=loadCart();
    const item=cart.find(i=>i.product===product);
    if(!item) return;
    item.qty=Math.max(1,Math.min(99,qty));
    saveCart(cart);
  }
  function removeItem(product){
    saveCart(loadCart().filter(i=>i.product!==product));
  }

  function cartMarkup(){
    const cart=loadCart();
    if(!cart.length) return '<div class="cart-empty">Your bag is empty.<br><br>Browse the catalog to add research materials or laboratory supplies.</div>';
    return cart.map(i=>`
      <div class="cart-line">
        <div>
          <h4>${i.product}</h4>
          <div class="unit">${money(i.price)} each${rate(i.qty)?` · ${Math.round(rate(i.qty)*100)}% quantity discount`:``}</div>
          <div class="cart-line-actions">
            <div class="mini-qty">
              <button type="button" data-cart-minus="${encodeURIComponent(i.product)}">−</button>
              <span>${i.qty}</span>
              <button type="button" data-cart-plus="${encodeURIComponent(i.product)}">+</button>
            </div>
            <button class="remove-line" type="button" data-cart-remove="${encodeURIComponent(i.product)}">Remove</button>
          </div>
        </div>
        <div class="cart-line-total">${money(lineGross(i)-lineDiscount(i))}</div>
      </div>`).join("");
  }

  function refreshCartUI(){
    const cart=loadCart();
    document.querySelectorAll("[data-cart-count],#cartCount").forEach(el=>el.textContent=cartCount(cart));
    const items=document.getElementById("cartItemsV8");
    if(items) items.innerHTML=cartMarkup();

    const merch=merchandise(cart), save=savings(cart), sub=subtotal(cart), ship=shipping(cart), tot=total(cart);
    const values={
      cartMerchandiseV8:money(merch),
      cartSavingsV8:"−"+money(save),
      cartSubtotalV8:money(sub),
      cartShippingV8:ship===0&&cart.length?"FREE":money(ship),
      cartTotalV8:money(tot)
    };
    Object.entries(values).forEach(([id,val])=>{const el=document.getElementById(id);if(el)el.textContent=val;});
    const progress=document.getElementById("shippingProgressV8");
    if(progress){
      if(!cart.length) progress.textContent="Free standard shipping on $99+.";
      else if(sub>=99) progress.textContent="✓ Free standard shipping unlocked.";
      else progress.textContent=`Add ${money(99-sub)} more for free standard shipping.`;
    }
    const checkout=document.getElementById("cartCheckoutV8");
    if(checkout) checkout.classList.toggle("disabled",!cart.length);

    document.querySelectorAll("[data-cart-minus]").forEach(b=>b.onclick=()=>{
      const p=decodeURIComponent(b.dataset.cartMinus);
      const i=loadCart().find(x=>x.product===p); if(i)setQty(p,i.qty-1);
    });
    document.querySelectorAll("[data-cart-plus]").forEach(b=>b.onclick=()=>{
      const p=decodeURIComponent(b.dataset.cartPlus);
      const i=loadCart().find(x=>x.product===p); if(i)setQty(p,i.qty+1);
    });
    document.querySelectorAll("[data-cart-remove]").forEach(b=>b.onclick=()=>removeItem(decodeURIComponent(b.dataset.cartRemove)));
  }

  function openCart(){
    document.getElementById("cartBackdropV8")?.classList.add("open");
    document.getElementById("cartDrawerV8")?.classList.add("open");
    document.body.style.overflow="hidden";
    refreshCartUI();
  }
  function closeCart(){
    document.getElementById("cartBackdropV8")?.classList.remove("open");
    document.getElementById("cartDrawerV8")?.classList.remove("open");
    document.body.style.overflow="";
  }

  // Product-page quantity widgets.
  document.querySelectorAll("[data-qty-box]").forEach(box=>{
    const input=box.querySelector("input");
    const minus=box.querySelector("[data-minus]");
    const plus=box.querySelector("[data-plus]");
    const page=box.closest(".detail-info");
    const base=Number(page?.querySelector("[data-unit-price]")?.dataset.unitPrice||0);
    const totalEl=page?.querySelector("[data-total-price]");
    const savingsEl=page?.querySelector("[data-savings]");
    const addBtn=page?.querySelector(".detail-add[data-product]");
    function refresh(){
      let q=Math.max(1,Math.min(99,parseInt(input.value||"1",10))); input.value=q;
      const r=rate(q), gross=base*q, net=gross*(1-r);
      if(totalEl) totalEl.textContent=money(net);
      if(savingsEl) savingsEl.textContent=r?`Quantity discount: ${Math.round(r*100)}% off · You save ${money(gross-net)}`:"Buy 3+ save 5% · Buy 5+ save 10%";
      if(addBtn)addBtn.dataset.qty=q;
    }
    minus?.addEventListener("click",()=>{input.value=Math.max(1,+input.value-1);refresh()});
    plus?.addEventListener("click",()=>{input.value=Math.min(99,+input.value+1);refresh()});
    input?.addEventListener("change",refresh); refresh();
  });

  // Add-to-bag buttons.
  document.querySelectorAll(".add[data-product],.detail-add[data-product]").forEach(btn=>{
    btn.addEventListener("click",()=>{
      if(btn.disabled)return;
      addItem(btn.dataset.product,Number(btn.dataset.price),Math.max(1,Number(btn.dataset.qty||1)));
    });
  });

  // Cart drawer controls.
  document.querySelectorAll("#cartOpen,[data-open-cart]").forEach(b=>b.addEventListener("click",openCart));
  document.getElementById("cartCloseV8")?.addEventListener("click",closeCart);
  document.getElementById("cartBackdropV8")?.addEventListener("click",closeCart);

  // Checkout page.
  const checkoutRoot=document.getElementById("checkoutRootV8");
  if(checkoutRoot){
    const cart=loadCart();
    const empty=document.getElementById("checkoutEmptyV8");
    const layout=document.getElementById("checkoutLayoutV8");
    if(!cart.length){
      empty.style.display="block"; layout.style.display="none";
    }else{
      empty.style.display="none"; layout.style.display="grid";
      const list=document.getElementById("checkoutSummaryItemsV8");
      list.innerHTML=cart.map(i=>`
        <div class="checkout-summary-line">
          <div><b>${i.product}</b><span>Qty ${i.qty}${rate(i.qty)?` · ${Math.round(rate(i.qty)*100)}% discount`:``}</span></div>
          <div class="checkout-summary-price">${money(lineGross(i)-lineDiscount(i))}</div>
        </div>`).join("");
      document.getElementById("checkoutMerchV8").textContent=money(merchandise(cart));
      document.getElementById("checkoutSaveV8").textContent="−"+money(savings(cart));
      document.getElementById("checkoutSubV8").textContent=money(subtotal(cart));
      document.getElementById("checkoutShipV8").textContent=shipping(cart)===0?"FREE":money(shipping(cart));
      document.getElementById("checkoutTotalV8").textContent=money(total(cart));
    }

    const form=document.getElementById("checkoutFormV8");
    form?.addEventListener("submit",async(e)=>{
      e.preventDefault();
      const status=document.getElementById("checkoutStatusV8");
      const submit=document.getElementById("checkoutSubmitV8");
      const data=Object.fromEntries(new FormData(form).entries());
      const c=loadCart();
      if(!c.length){ status.textContent="Your bag is empty."; return; }
      if(!data.paymentMethod){ status.textContent="Choose a payment method."; return; }
      if(!data.age21 || !data.researchOnly || !data.noHumanUse){
        status.textContent="Please complete all required research-use confirmations.";
        return;
      }
      submit.disabled=true; status.textContent="Creating your order…";
      const payload={
        customer:{
          firstName:data.firstName,lastName:data.lastName,email:data.email,phone:data.phone||"",
          address1:data.address1,address2:data.address2||"",city:data.city,state:data.state,zip:data.zip,country:"US"
        },
        acknowledgments:{age21:true,researchOnly:true,noHumanUse:true},
        paymentMethod:data.paymentMethod,
        items:c,
        merchandise:merchandise(c),savings:savings(c),subtotal:subtotal(c),shipping:shipping(c),total:total(c)
      };

      let order;
      try{
        const res=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        if(!res.ok)throw new Error("server");
        order=await res.json();
      }catch(err){
        // Static preview fallback. Production deployment should use /api/orders.
        const now=new Date();
        const code="AVX-"+now.getFullYear().toString().slice(-2)+String(now.getMonth()+1).padStart(2,"0")+String(now.getDate()).padStart(2,"0")+"-"+Math.random().toString(36).slice(2,7).toUpperCase();
        order={ok:true,orderNumber:code,status:"PENDING",total:payload.total,email:payload.customer.email,preview:true};
      }
      localStorage.setItem(LAST_ORDER_KEY,JSON.stringify(order));
      localStorage.removeItem(CART_KEY);
      window.location.href="payment.html";
    });
  }

  // Confirmation page.
  const confirm=document.getElementById("confirmationV8");
  if(confirm){
    let order={};
    try{order=JSON.parse(localStorage.getItem(LAST_ORDER_KEY)||"{}")}catch(e){}
    document.getElementById("confirmOrderV8").textContent=order.orderNumber||"Order created";
    document.getElementById("confirmEmailV8").textContent=order.email||"—";
    document.getElementById("confirmTotalV8").textContent=money(order.total||0);
    if(order.preview){
      document.getElementById("confirmPreviewNoteV8").textContent="This order was created in static preview mode. On the hosted site, the order will be saved to the Aurevix order database and the confirmation email workflow can run automatically.";
    }
  }

  refreshCartUI();
  window.AurevixCart={loadCart,saveCart,addItem,subtotal,total};
})();

document.addEventListener("DOMContentLoaded",()=>{
  document.querySelectorAll(".payment-method input[type=radio]").forEach(r=>{
    r.addEventListener("change",()=>{
      document.querySelectorAll(".payment-method").forEach(x=>x.classList.remove("active"));
      r.closest(".payment-method")?.classList.add("active");
    });
  });
  if(document.getElementById("paymentRootV9")){
    let order={}; try{order=JSON.parse(localStorage.getItem("aurevix_last_order")||"{}")}catch(e){}
    const method=(order.paymentMethod||"").toLowerCase();
    const labels={cashapp:"Cash App",venmo:"Venmo",zelle:"Zelle",paypal:"PayPal",btc:"Bitcoin"};
    document.getElementById("paymentOrderV9").textContent=order.orderNumber||"—";
    document.getElementById("paymentTotalV9").textContent="$"+Number(order.total||0).toFixed(2);
    document.getElementById("paymentMethodV9").textContent=labels[method]||"Manual payment";
    fetch("payment-config.json").then(r=>r.json()).then(cfg=>{
      const c=cfg[method]||{};
      const dest=document.getElementById("paymentDestinationV9");
      dest.textContent=c.handle||"Payment destination not configured yet";
      if(!c.handle) dest.classList.add("placeholder");
      document.getElementById("paymentMethodNoteV9").textContent=c.note||"";
    }).catch(()=>{});
    document.getElementById("savePaymentRefV9")?.addEventListener("click",async()=>{
      const reference=document.getElementById("paymentReferenceV9").value.trim();
      const status=document.getElementById("paymentRefStatusV9");
      if(!reference){status.textContent="Enter the transaction/reference ID first.";return;}
      const payload={orderNumber:order.orderNumber,email:order.email,paymentMethod:order.paymentMethod,reference};
      try{
        const res=await fetch("/api/payment-reference",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        if(!res.ok) throw new Error();
        status.textContent="Payment reference received. Your order is awaiting verification.";
      }catch(e){
        localStorage.setItem("aurevix_payment_reference",JSON.stringify(payload));
        status.textContent="Saved in preview mode. On the hosted site this will be recorded with your order.";
      }
    });
  }
});
