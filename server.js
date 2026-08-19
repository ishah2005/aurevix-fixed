
const express = require("express");
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, "data", "aurevix.sqlite");
fs.mkdirSync(path.dirname(DB_PATH), {recursive:true});

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  status TEXT NOT NULL,
  payment_status TEXT NOT NULL,
  payment_method TEXT,
  payment_reference TEXT,
  payment_reference_submitted_at TEXT,
  payment_verified_at TEXT,
  customer_first_name TEXT NOT NULL,
  customer_last_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT,
  address1 TEXT NOT NULL,
  address2 TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  zip TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'US',
  merchandise REAL NOT NULL,
  savings REAL NOT NULL,
  subtotal REAL NOT NULL,
  shipping REAL NOT NULL,
  total REAL NOT NULL,
  age21 INTEGER NOT NULL DEFAULT 0,
  research_only INTEGER NOT NULL DEFAULT 0,
  no_human_use INTEGER NOT NULL DEFAULT 0,
  carrier TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  shipped_at TEXT,
  cancelled_at TEXT
);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product TEXT NOT NULL,
  qty INTEGER NOT NULL,
  unit_price REAL NOT NULL,
  discount_rate REAL NOT NULL DEFAULT 0,
  lot_number TEXT,
  coa_path TEXT,
  FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
);
`);

app.use(express.json({limit:"300kb"}));

function adminPageAuth(req,res,next){
  const user = process.env.ADMIN_USERNAME || "";
  const pass = process.env.ADMIN_PASSWORD || "";
  if(!user || !pass){
    return res.status(503).send("Admin access is not configured.");
  }
  const header = req.get("authorization") || "";
  if(!header.startsWith("Basic ")){
    res.set("WWW-Authenticate",'Basic realm="Aurevix Admin", charset="UTF-8"');
    return res.status(401).send("Authentication required.");
  }
  let decoded="";
  try{
    decoded=Buffer.from(header.slice(6),"base64").toString("utf8");
  }catch(e){}
  const idx=decoded.indexOf(":");
  const suppliedUser=idx>=0?decoded.slice(0,idx):"";
  const suppliedPass=idx>=0?decoded.slice(idx+1):"";
  if(suppliedUser!==user || suppliedPass!==pass){
    res.set("WWW-Authenticate",'Basic realm="Aurevix Admin", charset="UTF-8"');
    return res.status(401).send("Invalid credentials.");
  }
  next();
}

app.use("/admin.html", adminPageAuth);
app.use("/admin-v11.js", adminPageAuth);

app.use(express.static(__dirname));

const catalog = {
  "GHK-Cu 100 mg": {price:49.99, coa:"assets/coa-ghkcu-jp20260010.pdf", defaultLot:"JP20260010"},
  "Benzyl Alcohol Water 3 mL": {price:5.99, coa:null, defaultLot:null},
  "Benzyl Alcohol Water 10 mL": {price:14.99, coa:null, defaultLot:null}
};

function createOrderNumber(){
  const d = new Date();
  const stamp = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}`;
  return `AVX-${stamp}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;
}
function adminAuthorized(req){
  const supplied = req.get("x-admin-key");
  return Boolean(process.env.ADMIN_KEY && supplied && supplied === process.env.ADMIN_KEY);
}
function trackingUrl(carrier, number){
  if(!number) return null;
  const encoded = encodeURIComponent(number);
  if(carrier==="USPS") return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encoded}`;
  if(carrier==="UPS") return `https://www.ups.com/track?loc=en_US&tracknum=${encoded}`;
  if(carrier==="FedEx") return `https://www.fedex.com/fedextrack/?trknbr=${encoded}`;
  return null;
}
function serializeOrder(row){
  const items = db.prepare("SELECT product,qty,unit_price AS price,discount_rate AS discount,lot_number AS lotNumber,coa_path AS coaPath FROM order_items WHERE order_id=? ORDER BY id").all(row.id);
  return {
    orderNumber: row.order_number,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    status: row.status,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    paymentReferenceSubmittedAt: row.payment_reference_submitted_at,
    paymentVerifiedAt: row.payment_verified_at,
    customer: {
      firstName: row.customer_first_name,
      lastName: row.customer_last_name,
      email: row.customer_email,
      phone: row.customer_phone || "",
      address1: row.address1,
      address2: row.address2 || "",
      city: row.city,
      state: row.state,
      zip: row.zip,
      country: row.country
    },
    items,
    merchandise: row.merchandise,
    savings: row.savings,
    subtotal: row.subtotal,
    shipping: row.shipping,
    total: row.total,
    acknowledgments: {
      age21: Boolean(row.age21),
      researchOnly: Boolean(row.research_only),
      noHumanUse: Boolean(row.no_human_use)
    },
    fulfillment: {
      carrier: row.carrier,
      trackingNumber: row.tracking_number,
      trackingUrl: row.tracking_url,
      shippedAt: row.shipped_at
    }
  };
}

app.post("/api/orders",(req,res)=>{
  const body=req.body||{};
  const customer=body.customer||{};
  const items=Array.isArray(body.items)?body.items:[];

  if(!customer.firstName || !customer.lastName || !customer.email || !customer.address1 || !customer.city || !customer.state || !customer.zip){
    return res.status(400).json({ok:false,error:"Missing required shipping information."});
  }
  if(!body.acknowledgments?.age21 || !body.acknowledgments?.researchOnly || !body.acknowledgments?.noHumanUse){
    return res.status(400).json({ok:false,error:"Required acknowledgments were not completed."});
  }
  if(!items.length) return res.status(400).json({ok:false,error:"Cart is empty."});

  let merchandise=0,savings=0;
  const cleanItems=[];
  for(const raw of items){
    const product=catalog[raw.product];
    if(!product) return res.status(400).json({ok:false,error:"Invalid product."});
    const qty=Math.max(1,Math.min(99,parseInt(raw.qty,10)||1));
    const discount=qty>=5?.10:qty>=3?.05:0;
    merchandise+=product.price*qty;
    savings+=product.price*qty*discount;
    cleanItems.push({
      product:raw.product,qty,price:product.price,discount,
      lotNumber:product.defaultLot,coaPath:product.coa
    });
  }

  const subtotal=Number((merchandise-savings).toFixed(2));
  const shipping=subtotal>=99?0:5.99;
  const total=Number((subtotal+shipping).toFixed(2));
  const now=new Date().toISOString();
  const orderNumber=createOrderNumber();

  const insertOrder=db.prepare(`
    INSERT INTO orders (
      order_number,created_at,updated_at,status,payment_status,payment_method,
      customer_first_name,customer_last_name,customer_email,customer_phone,
      address1,address2,city,state,zip,country,
      merchandise,savings,subtotal,shipping,total,
      age21,research_only,no_human_use
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `);
  const insertItem=db.prepare(`
    INSERT INTO order_items(order_id,product,qty,unit_price,discount_rate,lot_number,coa_path)
    VALUES(?,?,?,?,?,?,?)
  `);

  const tx=db.transaction(()=>{
    const result=insertOrder.run(
      orderNumber,now,now,"PENDING_PAYMENT","PENDING_VERIFICATION",body.paymentMethod||null,
      customer.firstName,customer.lastName,customer.email,customer.phone||"",
      customer.address1,customer.address2||"",customer.city,customer.state,customer.zip,"US",
      Number(merchandise.toFixed(2)),Number(savings.toFixed(2)),subtotal,shipping,total,
      1,1,1
    );
    for(const item of cleanItems){
      insertItem.run(result.lastInsertRowid,item.product,item.qty,item.price,item.discount,item.lotNumber,item.coaPath);
    }
  });
  tx();

  res.status(201).json({ok:true,orderNumber,status:"PENDING_PAYMENT",total,email:customer.email,paymentMethod:body.paymentMethod||null});
});

app.post("/api/payment-reference",(req,res)=>{
  const {orderNumber,email,paymentMethod,reference}=req.body||{};
  if(!orderNumber || !email || !reference) return res.status(400).json({ok:false,error:"Missing payment reference data."});
  const order=db.prepare("SELECT * FROM orders WHERE order_number=? AND lower(customer_email)=lower(?)").get(orderNumber,email);
  if(!order) return res.status(404).json({ok:false,error:"Order not found."});
  const now=new Date().toISOString();
  db.prepare(`
    UPDATE orders SET payment_reference=?,payment_method=COALESCE(?,payment_method),
    payment_reference_submitted_at=?,status='PAYMENT_SUBMITTED',
    payment_status='AWAITING_MANUAL_VERIFICATION',updated_at=?
    WHERE id=?
  `).run(String(reference).slice(0,150),paymentMethod||null,now,now,order.id);
  res.json({ok:true,status:"PAYMENT_SUBMITTED"});
});

app.get("/api/admin/orders",(req,res)=>{
  if(!adminAuthorized(req)) return res.status(401).json({ok:false,error:"Unauthorized"});
  const status=(req.query.status||"").trim();
  const q=(req.query.q||"").trim();
  let sql="SELECT * FROM orders WHERE 1=1";
  const params=[];
  if(status){ sql+=" AND status=?"; params.push(status); }
  if(q){
    sql+=" AND (order_number LIKE ? OR customer_email LIKE ? OR customer_first_name LIKE ? OR customer_last_name LIKE ?)";
    const like=`%${q}%`; params.push(like,like,like,like);
  }
  sql+=" ORDER BY created_at DESC LIMIT 500";
  const rows=db.prepare(sql).all(...params);
  res.json({ok:true,orders:rows.map(serializeOrder)});
});

app.get("/api/admin/stats",(req,res)=>{
  if(!adminAuthorized(req)) return res.status(401).json({ok:false,error:"Unauthorized"});
  const totalOrders=db.prepare("SELECT count(*) AS n FROM orders").get().n;
  const pending=db.prepare("SELECT count(*) AS n FROM orders WHERE status IN ('PENDING_PAYMENT','PAYMENT_SUBMITTED')").get().n;
  const paid=db.prepare("SELECT count(*) AS n FROM orders WHERE status='PAID'").get().n;
  const shipped=db.prepare("SELECT count(*) AS n FROM orders WHERE status='SHIPPED'").get().n;
  const revenue=db.prepare("SELECT COALESCE(sum(total),0) AS n FROM orders WHERE status IN ('PAID','PACKING','SHIPPED')").get().n;
  res.json({ok:true,totalOrders,pending,paid,shipped,revenue:Number(revenue||0)});
});

app.post("/api/admin/orders/:orderNumber/verify-payment",(req,res)=>{
  if(!adminAuthorized(req)) return res.status(401).json({ok:false,error:"Unauthorized"});
  const now=new Date().toISOString();
  const result=db.prepare(`
    UPDATE orders SET payment_status='VERIFIED',status='PAID',payment_verified_at=?,updated_at=? WHERE order_number=?
  `).run(now,now,req.params.orderNumber);
  if(!result.changes) return res.status(404).json({ok:false,error:"Order not found."});
  res.json({ok:true,status:"PAID"});
});

app.post("/api/admin/orders/:orderNumber/status",(req,res)=>{
  if(!adminAuthorized(req)) return res.status(401).json({ok:false,error:"Unauthorized"});
  const allowed=["PAID","PACKING","CANCELLED"];
  const status=String(req.body?.status||"");
  if(!allowed.includes(status)) return res.status(400).json({ok:false,error:"Invalid status."});
  const now=new Date().toISOString();
  const cancelledAt=status==="CANCELLED"?now:null;
  const result=db.prepare("UPDATE orders SET status=?,cancelled_at=COALESCE(?,cancelled_at),updated_at=? WHERE order_number=?")
    .run(status,cancelledAt,now,req.params.orderNumber);
  if(!result.changes) return res.status(404).json({ok:false,error:"Order not found."});
  res.json({ok:true,status});
});

app.post("/api/admin/orders/:orderNumber/tracking",(req,res)=>{
  if(!adminAuthorized(req)) return res.status(401).json({ok:false,error:"Unauthorized"});
  const carrier=String(req.body?.carrier||"");
  const trackingNumber=String(req.body?.trackingNumber||"").trim();
  if(!["USPS","UPS","FedEx"].includes(carrier) || !trackingNumber){
    return res.status(400).json({ok:false,error:"Carrier and tracking number are required."});
  }
  const url=trackingUrl(carrier,trackingNumber);
  const now=new Date().toISOString();
  const result=db.prepare(`
    UPDATE orders SET carrier=?,tracking_number=?,tracking_url=?,shipped_at=?,status='SHIPPED',updated_at=? WHERE order_number=?
  `).run(carrier,trackingNumber,url,now,now,req.params.orderNumber);
  if(!result.changes) return res.status(404).json({ok:false,error:"Order not found."});
  res.json({ok:true,status:"SHIPPED",trackingUrl:url});
});

app.get("/api/order-documents",(req,res)=>{
  const orderNumber=String(req.query.orderNumber||"").trim();
  const email=String(req.query.email||"").trim();
  if(!orderNumber || !email) return res.status(400).json({ok:false,error:"Order number and email are required."});
  const row=db.prepare("SELECT * FROM orders WHERE order_number=? AND lower(customer_email)=lower(?)").get(orderNumber,email);
  if(!row) return res.status(404).json({ok:false,error:"Order not found."});
  const order=serializeOrder(row);
  res.json({
    ok:true,
    orderNumber:order.orderNumber,
    status:order.status,
    items:order.items.filter(i=>i.lotNumber || i.coaPath)
  });
});

app.get("/api/health",(req,res)=>res.json({ok:true,database:"sqlite"}));
app.listen(PORT,()=>console.log(`Aurevix running at http://localhost:${PORT}`));
