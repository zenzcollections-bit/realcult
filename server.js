// REELCULT backend: Express + JSON file database (swap for MongoDB/Postgres when you scale)
const express = require("express"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const multer = require("multer");
// load .env file if present (no extra package needed)
try { fs.readFileSync(path.join(__dirname, ".env"), "utf8").split(/\r?\n/).forEach(l => { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/); if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }); } catch {}
const QRCode = require("qrcode");
const UPI_ID = process.env.UPI_ID || "", UPI_NAME = process.env.UPI_NAME || "REELCULT";
const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123"; // CHANGE in production
const SECRET = process.env.SECRET || "change-this-secret";
const DB_FILE = path.join(__dirname, "data", "db.json");
if (!process.env.ADMIN_PASSWORD) console.warn("⚠  Using default admin password. Set ADMIN_PASSWORD before going live.");

const SEED = [
 ["Neon Noir Embroidered Shirt","Shirts",3499,150],["Last Reel Graphic Tee","T-Shirts",1799,300],["Midnight Heist Hoodie","Hoodies",4299,120],
 ["Dune Runner High-Tops","Shoes",6999,80],["Cargo Syndicate Trousers","Trousers",3999,100],["Space Odyssey Poster 24x36","Posters",999,500],
 ["Retro Western Printed Shirt","Shirts",3199,140],["Cult Classic Oversized Tee","T-Shirts",1999,250],["Director's Cut Zip Hoodie","Hoodies",4799,90],
 ["Chase Scene Sneakers","Shoes",7499,60],["Gangster Pinstripe Pants","Trousers",4199,110],["Sci-Fi Grid Poster 18x24","Posters",799,400]
];
const HUES = [75,20,200,280,150,330,45,10,230,100,180,300];

const CATALOG = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "catalog.json"), "utf8")); } catch { return []; } })();
function readDB() {
  const db = rawRead();
  if (!db.seed2 && CATALOG.length) { // add the 50-product catalogue once (also upgrades older databases)
    const have = new Set(db.products.map(p => p.id));
    CATALOG.forEach(c => { if (!have.has(c.id)) db.products.push({ ...c }); });
    db.seed2 = true; writeDB(db);
  }
  return db;
}
function rawRead() {
  try { const d = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); d.products.forEach(p => { if (!p.images && p.id >= 1 && p.id <= 12) p.images = [1,2,3].map(n => "/img/p"+p.id+"-"+n+".svg"); }); return d; }
  catch {
    const db = { products: SEED.map((p,i) => ({ id:i+1, name:p[0], cat:p[1], price:p[2], edition:p[3], sold:0, hue:HUES[i], images:[1,2,3].map(n => "/img/p"+(i+1)+"-"+n+".svg") })), orders: [] };
    writeDB(db); return db;
  }
}
function writeDB(db) { fs.mkdirSync(path.dirname(DB_FILE), { recursive: true }); fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }

// --- tiny signed-token auth (no extra dependencies) ---
const sign = s => crypto.createHmac("sha256", SECRET).update(s).digest("hex");
function makeToken() { const exp = String(Date.now() + 12*3600*1000); return exp + "." + sign(exp); }
function auth(req, res, next) {
  const [exp, sig] = (req.headers.authorization || "").replace("Bearer ", "").split(".");
  if (exp && sig && Number(exp) > Date.now() && sig === sign(exp)) return next();
  res.status(401).json({ error: "Unauthorized" });
}

app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public")));

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, "public", "img"),
    filename: (req, file, cb) => {
      const ext = ({ "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" })[file.mimetype];
      cb(null, "upload-" + Date.now() + "-" + crypto.randomBytes(4).toString("hex") + ext);
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPG, PNG and WebP images are allowed"));
  }
});

// Public
app.get("/api/products", (req, res) => res.json(readDB().products));

app.post("/api/orders", (req, res) => {
  const { name, email, address, pay, items, utr } = req.body || {};
  if (!name || !/^\S+@\S+\.\S+$/.test(email || "") || !address || !Array.isArray(items) || !items.length)
    return res.status(400).json({ error: "Please fill all details correctly" });
  const db = readDB(); let total = 0, count = 0; const lines = [];
  const method = ["UPI","Cash on delivery"].includes(pay) ? pay : "UPI";
  const ref = String(utr || "").trim().toUpperCase();
  if (method === "UPI") {
    if (!/^[A-Z0-9]{8,24}$/.test(ref)) return res.status(400).json({ error: "Enter the UPI transaction ID (UTR) after paying" });
    if (db.orders.some(o => o.utr === ref)) return res.status(409).json({ error: "This transaction ID was already used" });
  }
  for (const it of items) {
    const p = db.products.find(x => x.id == it.id), q = Math.floor(Number(it.q));
    if (!p || !(q > 0)) return res.status(400).json({ error: "Invalid item" });
    if (p.edition - p.sold < q) return res.status(409).json({ error: p.name + " has only " + (p.edition - p.sold) + " left" });
    lines.push({ p, q, sz: String(it.sz || "").slice(0, 5) });
  }
  for (const l of lines) { l.p.sold += l.q; total += l.p.price * l.q; count += l.q; }
  const order = { id: "RC" + (1001 + db.orders.length), name: String(name).slice(0,80), email, address: String(address).slice(0,300),
    pay: method, utr: method === "UPI" ? ref : "", payStatus: method === "UPI" ? "Awaiting verification" : "COD", total, items: count, status: "New",
    lines: lines.map(l => ({ id: l.p.id, name: l.p.name, sz: l.sz, q: l.q, price: l.p.price })), date: new Date().toISOString() };
  db.orders.unshift(order); writeDB(db);
  res.json({ id: order.id, total });
});

// UPI: server computes the real total and builds the QR / deep link
app.post("/api/upi-intent", async (req, res) => {
  if (!UPI_ID) return res.json({});
  const db = readDB(); let total = 0;
  for (const it of (req.body || {}).items || []) { const p = db.products.find(x => x.id == it.id), q = Math.floor(Number(it.q)); if (p && q > 0) total += p.price * q; }
  if (!total) return res.status(400).json({ error: "Empty bag" });
  const link = "upi://pay?pa=" + encodeURIComponent(UPI_ID) + "&pn=" + encodeURIComponent(UPI_NAME) + "&am=" + total.toFixed(2) + "&cu=INR&tn=" + encodeURIComponent("REELCULT order");
  res.json({ qr: await QRCode.toDataURL(link, { margin: 1, width: 320 }), link, total, name: UPI_NAME });
});

// Admin
app.post("/api/login", (req, res) => {
  if ((req.body || {}).password === ADMIN_PASSWORD) return res.json({ token: makeToken() });
  res.status(401).json({ error: "Wrong password" });
});
app.get("/api/orders", auth, (req, res) => res.json(readDB().orders));
app.post("/api/upload", auth, imageUpload.array("images", 3), (req, res) => {
  res.json({ paths: (req.files || []).map(file => "/img/" + file.filename) });
});
app.patch("/api/orders/:id", auth, (req, res) => {
  const db = readDB(), o = db.orders.find(x => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: "Not found" });
  o.status = String(req.body.status || o.status); if (req.body.payStatus) o.payStatus = String(req.body.payStatus); writeDB(db); res.json(o);
});
app.post("/api/products", auth, (req, res) => {
  const { name, cat, price, edition } = req.body || {};
  if (!name || !cat || !(price > 0) || !(edition > 0)) return res.status(400).json({ error: "Invalid product" });
  const db = readDB();
  const p = { id: Date.now(), name: String(name), cat, price: +price, edition: +edition, sold: 0, hue: Math.floor(Math.random()*360), images: (Array.isArray(req.body.images) ? req.body.images : String(req.body.images || "").split(",")).map(x => String(x).trim()).filter(x => /^(\/img\/|https:\/\/)/.test(x)).slice(0, 3) };
  db.products.unshift(p); writeDB(db); res.json(p);
});
app.put("/api/products/:id", auth, (req, res) => {
  const db = readDB(), p = db.products.find(x => x.id == req.params.id);
  if (!p) return res.status(404).json({ error: "Not found" });
  for (const k of ["name","cat"]) if (req.body[k]) p[k] = String(req.body[k]);
  for (const k of ["price","edition"]) if (req.body[k] > 0) p[k] = +req.body[k];
  writeDB(db); res.json(p);
});
app.delete("/api/products/:id", auth, (req, res) => {
  const db = readDB(); db.products = db.products.filter(x => x.id != req.params.id); writeDB(db); res.json({ ok: true });
});

app.listen(PORT, () => console.log("REELCULT running → http://localhost:" + PORT + "  (admin: /admin.html)"));
