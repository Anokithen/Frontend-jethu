"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { money, type Product } from "@/lib/catalog";
import { useStore } from "./store-context";
import { checkAdmin, createCatalogProduct, currentUser, deleteCatalogProduct, listUsers, listAdminOrders, signOut, updateCatalogProduct, uploadProductImage, saveStorefrontHeroImage, getMyOrders, getUserActivity, setUserBanned, createOrder, savePricesCheckoutEnabled, type AuthUser } from "@/lib/auth";

type Customer = AuthUser;
type Purchase = { id: string; email?: string; created: string; total: number; lines: { name: string; category?: string; size?: string; quantity: number; price: number }[] };

function SalesAreaChart({ orders }: { orders: Purchase[] }) {
  const days = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const totals = new Map<string, number>();
    for (const order of orders) {
      const date = new Date(order.created);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      totals.set(key, (totals.get(key) || 0) + order.total);
    }
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - 6 + index);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      return { label: date.toLocaleDateString(undefined, { weekday: "short" }), total: totals.get(key) || 0 };
    });
  }, [orders]);
  const maximum = Math.max(...days.map(day => day.total), 1);
  const points = days.map((day, index) => ({
    ...day,
    x: 10 + index * 49,
    y: 84 - (day.total / maximum) * 58,
  }));
  const line = points.map((point, index) => `${index ? "L" : "M"}${point.x},${point.y}`).join(" ");
  const area = `${line} L304,86 L10,86 Z`;
  const total = days.reduce((sum, day) => sum + day.total, 0);

  return <section className="sales-chart-card" aria-label="Demo sales over the last seven days">
    <div className="sales-chart-heading"><div><p className="eyebrow">LAST 7 DAYS</p><h2>SALES OVERVIEW</h2></div><strong>{money(total)}</strong></div>
    <svg className="sales-area-chart" viewBox="0 0 314 112" role="img" aria-label={`Demo sales total ${money(total)} over the last seven days`}>
      <line className="sales-chart-gridline" x1="10" y1="26" x2="304" y2="26"/><line className="sales-chart-gridline" x1="10" y1="56" x2="304" y2="56"/><line className="sales-chart-gridline" x1="10" y1="86" x2="304" y2="86"/>
      <path className="sales-chart-area" d={area}/><path className="sales-chart-line" d={line}/>
      {points.map(point => <g key={point.label}><circle className="sales-chart-point" cx={point.x} cy={point.y} r="3"><title>{point.label}: {money(point.total)}</title></circle><text className="sales-chart-day" x={point.x} y="106" textAnchor="middle">{point.label}</text></g>)}
    </svg>
    {!total && <p className="sales-chart-empty">No demo sales recorded in the last 7 days.</p>}
  </section>;
}

export function AccountPage() {
  const { cart, wishlist } = useStore();
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [orders, setOrders] = useState<Purchase[]>([]); const [message, setMessage] = useState("");
  useEffect(() => { let active=true; if(localStorage.getItem("jf-access-token")) currentUser().then(user=>{if(active){setCustomer(user);localStorage.setItem("jf-customer",JSON.stringify(user)); if(user.role==="customer") getMyOrders().then(rows=>active&&setOrders(rows as Purchase[])).catch(()=>{});}}).catch(()=>{signOut();}).finally(()=>{localStorage.removeItem("jf-users");}); else { localStorage.removeItem("jf-users"); } return ()=>{active=false}; }, []);
  const mine = orders.filter(o => o.email === customer?.email);
  const totals = useMemo(() => mine.flatMap(o => o.lines).reduce((out, line) => { if(line.category) out[line.category] = (out[line.category] || 0) + line.quantity; return out; }, {} as Record<string, number>), [mine]);
  function logout() { signOut(); setCustomer(null); }
  return <main className="page-shell account-page"><p className="eyebrow">JETHU FASHION · ACCOUNT</p>{!customer ? <><h1>YOUR ACCOUNT</h1><p className="local-note">Sign in to view your profile, wishlist activity, and order history.</p><Link href="/login" className="button dark">SIGN IN</Link><p className="auth-switch"><Link href="/signup">Create an account</Link></p></> : <><h1>{"WELCOME, " + customer.name.toUpperCase()}</h1><div className="profile-toolbar"><div><b>{customer.email}</b><p>{customer.role === "admin" ? "Administrator" : mine.length + " recorded orders"}</p></div><button className="button outline" onClick={logout}>LOG OUT</button></div>{customer.role==="admin" ? <section className="profile-card admin-profile"><h2>ADMIN CONTROL CENTER</h2><p>Manage the store catalogue and registered accounts.</p><Link href="/admin/panel" className="button dark">OPEN ADMIN DASHBOARD</Link></section> : <><section className="profile-card"><h2>YOUR PURCHASES</h2>{mine.length ? mine.map(order=><article className="purchase-record" key={order.id}><b>Order {order.id}</b><span>{new Date(order.created).toLocaleDateString()}</span><strong>{money(order.total)}</strong><p>{order.lines.map(line=>line.name+(line.size?` · ${line.size}`:"")+" × "+line.quantity).join(" · ")}</p></article>) : <p>No purchases recorded yet.</p>}</section><section className="profile-card"><h2>YOUR STYLE</h2><p>Items in your wishlist: <b>{wishlist.length}</b></p><p>Items currently in your bag: <b>{cart.reduce((n,l)=>n+l.quantity,0)}</b></p><div className="interest-grid">{["Women","Men","Accessories","Kids"].map(category=><div key={category}><b>{category}</b><span>{totals[category] || 0} items purchased</span></div>)}</div></section><Link href="/collections/new-in" className="button dark">CONTINUE SHOPPING</Link></>}</>}<p className="admin-access"><Link href="/">Back to home</Link></p></main>;
}

export function AdminAccountsPage() {
  const [users,setUsers]=useState<AuthUser[]>([]); const [access,setAccess]=useState<"checking"|"allowed"|"denied">("checking");
  const [selected,setSelected]=useState<number|null>(null); const [activity,setActivity]=useState<Record<number,Awaited<ReturnType<typeof getUserActivity>>>>({}); const [notice,setNotice]=useState("");
  useEffect(()=>{let active=true;checkAdmin().then(()=>listUsers()).then(rows=>{if(active){setUsers(rows);setAccess("allowed");}}).catch(()=>active&&setAccess("denied"));return()=>{active=false};},[]);
  async function showActivity(id:number){if(selected===id){setSelected(null);return;}setSelected(id);setNotice("");if(!activity[id])try{const result=await getUserActivity(id);setActivity(old=>({...old,[id]:result}));}catch(error){setNotice(error instanceof Error?error.message:"Could not load account activity.");}}
  async function toggleBan(user:AuthUser){try{const saved=await setUserBanned(user.id,!user.is_banned);setUsers(rows=>rows.map(row=>row.id===user.id?saved:row));setActivity(old=>old[user.id]?({...old,[user.id]:{...old[user.id],user:saved}}):old);setNotice(saved.is_banned?"Account access suspended.":"Account access restored.");}catch(error){setNotice(error instanceof Error?error.message:"Could not update account access.");}}
  if(access==="checking")return <main className="page-shell"><p>Checking admin access…</p></main>;
  if(access==="denied")return <main className="page-shell"><h1>ADMIN SIGN IN REQUIRED</h1><Link className="button dark" href="/login">SIGN IN</Link></main>;
  return <main className="page-shell admin-page"><p className="eyebrow">JETHU FASHION · ADMIN</p><h1>CUSTOMER ACCOUNTS</h1><p className="local-note">Review each customer’s saved wishlist and order history. Account suspension immediately revokes existing sessions.</p><div className="admin-toolbar"><h2>{users.length} ACCOUNTS</h2><Link className="button outline" href="/admin/panel">BACK TO DASHBOARD</Link></div>{notice&&<p className="admin-notice" role="status">{notice}</p>}<div className="account-admin-list">{users.map(user=><article className="profile-card account-admin-card" key={user.id}><div className="account-admin-heading"><div><h2>{user.name}</h2><p>{user.email}</p><p>Mobile: {user.phone || "Not provided"}</p><small>{user.role} · Joined {user.created_at?new Date(user.created_at).toLocaleDateString():"date unavailable"} · {user.is_banned?"Suspended":"Active"}</small></div><div className="account-admin-actions"><button className="button outline" onClick={()=>void showActivity(user.id)}>{selected===user.id?"HIDE ACTIVITY":"VIEW ACTIVITY"}</button>{user.role!=="admin"&&<button className={user.is_banned?"button dark":"button danger"} onClick={()=>void toggleBan(user)}>{user.is_banned?"RESTORE ACCESS":"SUSPEND ACCOUNT"}</button>}</div></div>{selected===user.id&&<div className="account-activity">{!activity[user.id]?<p>Loading account activity…</p>:<><section><h3>WISHLIST · {activity[user.id].wishlist.length}</h3>{activity[user.id].wishlist.length?<div className="account-wishlist-grid">{activity[user.id].wishlist.map((product,index)=><div className="account-wishlist-item" key={String(product.id||index)}>{product.image&&<img src={product.image} alt=""/>}<span>{product.name||"Saved product"}</span></div>)}</div>:<p>No saved wishlist items.</p>}</section><section><h3>ORDER HISTORY · {activity[user.id].orders.length}</h3>{activity[user.id].orders.length?activity[user.id].orders.map(order=><div className="admin-record" key={order.id}><b>{order.id}</b><span>{new Date(order.created).toLocaleDateString()}</span><span>{order.lines.map(line=>`${line.name}${line.size?` · ${line.size}`:""} × ${line.quantity}`).join(" · ")}</span><strong>{money(order.total)}</strong></div>):<p>No purchases recorded.</p>}</section></>}</div>}</article>)}</div>{!users.length&&<p>No accounts yet.</p>}<p className="admin-access"><Link href="/">Back to home</Link></p></main>;
}

const blank = (): Omit<Product,"id"> => ({ slug:"", name:"", category:"Women", price:0, image:"", color:"#c9ad6a", colorName:"Gold", sizes:["S","M","L"], isNew:true, description:"", material:"", fit:"Regular" });
export function AdminPage() {
  const { catalog, addProduct, updateProduct, deleteProduct, heroImageUrl, setHeroImageUrl, pricesCheckoutEnabled, setPricesCheckoutEnabled } = useStore();
  const [access, setAccess] = useState<"checking"|"allowed"|"denied">("checking");
  const [adminOrders, setAdminOrders] = useState<Purchase[]>([]); const [customers, setCustomers] = useState<Customer[]>([]);
  const [editing, setEditing] = useState<Product | null>(null); const [formOpen, setFormOpen] = useState(false); const [form, setForm] = useState<Omit<Product,"id">>(blank()); const [notice, setNotice] = useState(""); const [uploadingImage, setUploadingImage] = useState(false); const [savingProduct, setSavingProduct] = useState(false); const [heroImageDraft, setHeroImageDraft] = useState(heroImageUrl); const [heroImageFileName, setHeroImageFileName] = useState(""); const [uploadingHeroImage, setUploadingHeroImage] = useState(false); const [savingHeroImage, setSavingHeroImage] = useState(false); const [heroImageNotice, setHeroImageNotice] = useState("");
  const [catalogCategory, setCatalogCategory] = useState("All categories"); const [savingCommerceSetting, setSavingCommerceSetting] = useState(false); const [commerceNotice, setCommerceNotice] = useState("");
  const visibleCatalog = useMemo(() => catalogCategory === "All categories" ? catalog : catalog.filter(product => product.category === catalogCategory), [catalog, catalogCategory]);
  useEffect(() => { setHeroImageDraft(heroImageUrl); }, [heroImageUrl]);
  useEffect(() => { let active=true; checkAdmin().then(async()=>{const [users,orders]=await Promise.all([listUsers(),listAdminOrders()]);if(active){setCustomers(users);setAdminOrders(orders as Purchase[]);setAccess("allowed");}}).catch(()=>{if(active)setAccess("denied");}); return ()=>{active=false}; }, []);
  function start(product?: Product) { setFormOpen(true); setEditing(product || null); setForm(product ? { ...product, sizes:[...product.sizes] } : blank()); setNotice(""); }
  async function save(e: React.FormEvent) { e.preventDefault(); if (uploadingImage) { setNotice("Wait for the image upload to finish."); return; } if (!form.name.trim() || form.price < 0 || !form.image.trim()) { setNotice("Name, a valid price, and an image are required."); return; } const slug = form.slug.trim() || form.name.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/(^-|-$)/g,""); const product = { ...form, slug, id: editing?.id || "custom-"+Date.now() } as Product; setSavingProduct(true); setNotice("Saving product to the website…"); try { const saved = editing?.id.startsWith("p-") ? await updateCatalogProduct(product) : await createCatalogProduct(product); if (editing) deleteProduct(editing.id); addProduct(saved); setEditing(null); setForm(blank()); setFormOpen(false); setNotice("Product published to the website."); } catch(error) { setNotice(error instanceof Error ? error.message : "The product could not be saved."); } finally { setSavingProduct(false); } }
  async function uploadHeroImage(file?: File) { if (!file) return; setHeroImageFileName(file.name); const acceptedTypes = ["image/jpeg", "image/png", "image/webp"]; if (!acceptedTypes.includes(file.type)) { setHeroImageNotice("Choose a JPEG, PNG, or WebP image."); return; } if (file.size > 8 * 1024 * 1024) { setHeroImageNotice("Choose an image smaller than 8 MB."); return; } setUploadingHeroImage(true); setHeroImageNotice("Uploading image to Cloudinary…"); try { setHeroImageDraft(await uploadProductImage(file)); setHeroImageNotice("Upload complete. Publish it to update the homepage."); } catch(error) { setHeroImageNotice(error instanceof Error ? error.message : "The image could not be uploaded."); } finally { setUploadingHeroImage(false); } }
  async function saveHeroImage() { if (!heroImageDraft) return; setSavingHeroImage(true); setHeroImageNotice("Saving the homepage image…"); try { const savedUrl = await saveStorefrontHeroImage(heroImageDraft); setHeroImageUrl(savedUrl); setHeroImageDraft(savedUrl); setHeroImageNotice("The Everyday Edit image is live on the homepage."); } catch(error) { setHeroImageNotice(error instanceof Error ? error.message : "The homepage image could not be saved."); } finally { setSavingHeroImage(false); } }
  async function useImage(file?: File) { if (!file) return; const acceptedTypes = ["image/jpeg", "image/png", "image/webp"]; if (!acceptedTypes.includes(file.type)) { setNotice("Choose a JPEG, PNG, or WebP image."); return; } if (file.size > 8 * 1024 * 1024) { setNotice("Choose an image smaller than 8 MB."); return; } setUploadingImage(true); setNotice("Uploading image to Cloudinary…"); try { const imageUrl = await uploadProductImage(file); setForm(old => ({...old,image:imageUrl})); setNotice("Image uploaded to Cloudinary."); } catch(error) { setNotice(error instanceof Error ? error.message : "The image could not be uploaded."); } finally { setUploadingImage(false); } }
  if(access==="checking") return <main className="page-shell"><p>Checking admin access…</p></main>;
  if(access==="denied") return <main className="page-shell"><p className="eyebrow">ADMIN AREA</p><h1>ADMIN SIGN IN REQUIRED</h1><p className="local-note">Sign in with an administrator account to open store management.</p><Link className="button dark" href="/account">SIGN IN</Link></main>;
  return <main className="page-shell admin-page"><p className="eyebrow">JETHU FASHION · ADMIN</p><h1>STORE CONTROL CENTER</h1><p className="local-note">New and edited products are saved to the backend and shown across the storefront. New products are marked as new arrivals by default. Orders are recorded per customer account.</p><section className="profile-card commerce-visibility-admin"><h2>GOD Button</h2><p>Control whether visitors can see product prices and access the checkout area.</p><button type="button" className={pricesCheckoutEnabled ? "button dark" : "button outline"} disabled={savingCommerceSetting} aria-pressed={pricesCheckoutEnabled} onClick={async()=>{const next=!pricesCheckoutEnabled;setSavingCommerceSetting(true);setCommerceNotice("");try{const saved=await savePricesCheckoutEnabled(next);setPricesCheckoutEnabled(saved);setCommerceNotice(saved?"Product prices and checkout are visible.":"Product prices and checkout are hidden from visitors.");}catch(error){setCommerceNotice(error instanceof Error?error.message:"Could not update the store setting.");}finally{setSavingCommerceSetting(false);}}}>{savingCommerceSetting?"SAVING…":pricesCheckoutEnabled?"GOD Button · ON":"GOD Button · OFF"}</button>{commerceNotice&&<p className="admin-notice" role="status">{commerceNotice}</p>}</section><section className="profile-card hero-image-admin"><h2>EVERYDAY EDIT HOMEPAGE IMAGE</h2><p>Choose an image to upload it to Cloudinary, then publish it for every visitor. The saved Cloudinary URL can be reused elsewhere.</p><div className="hero-image-controls">{heroImageDraft && <img className="admin-preview" src={heroImageDraft} alt="Current Everyday Edit homepage image"/>}<label className={`hero-upload-control${uploadingHeroImage ? " is-uploading" : ""}`}><span className="hero-upload-heading">{uploadingHeroImage ? "Uploading your image…" : "Choose a homepage image"}</span><span className="hero-upload-specs">Accepted formats: JPEG, PNG, WebP · Maximum file size: 8 MB</span>{heroImageFileName && <span className="hero-upload-filename">Selected: {heroImageFileName}</span>}<span className="button outline hero-browse-button">{uploadingHeroImage ? "UPLOADING…" : "BROWSE FILES"}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingHeroImage || savingHeroImage} onChange={e=>{void uploadHeroImage(e.currentTarget.files?.[0]);e.currentTarget.value=""}}/></label></div>{heroImageNotice && <p className="admin-notice">{heroImageNotice}</p>}<button type="button" className="button dark" disabled={!heroImageDraft || uploadingHeroImage || savingHeroImage || heroImageDraft===heroImageUrl} onClick={()=>void saveHeroImage()}>{savingHeroImage ? "PUBLISHING…" : "PUBLISH HOMEPAGE IMAGE"}</button></section><div className="admin-stats"><Link href="/admin/products" className="admin-stat-link"><b>{catalog.length}</b><span>Products · manage catalogue</span></Link><Link href="/admin/accounts" className="admin-stat-link"><b>{customers.length}</b><span>Accounts · manage</span></Link><div><b>{adminOrders.length}</b><span>Demo orders</span></div><div><b>{money(adminOrders.reduce((sum,o)=>sum+o.total,0))}</b><span>Demo revenue</span></div></div><SalesAreaChart orders={adminOrders}/><div className="admin-toolbar"><h2>PRODUCT CATALOGUE <span>{catalog.length}</span></h2><label className="catalog-filter-label">CATEGORY<select value={catalogCategory} onChange={e=>setCatalogCategory(e.target.value)} aria-label="Filter product catalogue by category">{["All categories","Women","Men","Accessories"].map(category=><option key={category}>{category}</option>)}</select></label><Link className="button outline" href="/account">ACCOUNT</Link><button className="button dark" onClick={()=>start()}>+ ADD PRODUCT</button></div>{notice && <p className="admin-notice">{notice}</p>}{formOpen ? <form className="admin-form" onSubmit={save}><div className="form-grid"><label>Product name<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required/></label><label>URL slug<input value={form.slug} onChange={e=>setForm({...form,slug:e.target.value})} placeholder="generated from name"/></label><label>Category<select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>{["Women","Men","Accessories","Kids"].map(c=><option key={c}>{c}</option>)}</select></label><label>Price (LKR)<input type="number" min="0" value={form.price} onChange={e=>setForm({...form,price:Number(e.target.value)})}/></label><label>Color name<input value={form.colorName} onChange={e=>setForm({...form,colorName:e.target.value})}/></label><label>Color hex<input type="color" value={form.color} onChange={e=>setForm({...form,color:e.target.value})}/></label><label>Sizes (comma separated)<input value={form.sizes.join(", ")} onChange={e=>setForm({...form,sizes:e.target.value.split(",").map(s=>s.trim()).filter(Boolean)})}/></label><label>Material<input value={form.material} onChange={e=>setForm({...form,material:e.target.value})}/></label><label>Fit<input value={form.fit} onChange={e=>setForm({...form,fit:e.target.value})}/></label><label>Image URL<input value={form.image.startsWith("data:")?"Uploaded image selected":form.image} onChange={e=>setForm({...form,image:e.target.value})} placeholder="https://…"/></label><label className="file-field">Upload product image to Cloudinary<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingImage} onChange={e=>{void useImage(e.target.files?.[0]);e.currentTarget.value=""}}/><small>{uploadingImage ? "Uploading…" : "JPEG, PNG, or WebP · max 8 MB"}</small></label><label className="check-field"><input type="checkbox" checked={!!form.isNew} onChange={e=>setForm({...form,isNew:e.target.checked})}/> New arrival</label><label className="check-field"><input type="checkbox" checked={!!form.bestSeller} onChange={e=>setForm({...form,bestSeller:e.target.checked})}/> Best seller</label><label className="wide-field">Description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label></div>{form.image && <img className="admin-preview" src={form.image} alt="Product preview"/>}<div className="form-actions"><button className="button dark" disabled={uploadingImage || savingProduct}>{savingProduct ? "PUBLISHING…" : editing ? "SAVE CHANGES" : "PUBLISH PRODUCT"}</button><button type="button" className="button outline" disabled={uploadingImage || savingProduct} onClick={()=>{setFormOpen(false);setEditing(null);setForm(blank());setNotice("")}}>CANCEL</button></div></form> : null}<div className="admin-list">{visibleCatalog.length ? visibleCatalog.map(p=><article className="admin-product" key={p.id}><img src={p.image} alt=""/><div><Link className="admin-product-open" href={`/admin/panel/products/${encodeURIComponent(p.slug)}`}><b>{p.name}</b></Link><small>{p.category} · {money(p.price)} · {p.sizes.join(", ")}</small></div><button className="button outline" onClick={()=>start(p)}>EDIT</button><button className="delete-button" onClick={async()=>{if(!window.confirm("Delete "+p.name+" from the website?"))return;try{if(p.id.startsWith("p-"))await deleteCatalogProduct(p.id);deleteProduct(p.id);setNotice("Product removed from the website.");}catch(error){setNotice(error instanceof Error?error.message:"The product could not be deleted.");}}}>DELETE</button></article>) : <p className="admin-empty-filter">No products in this category yet.</p>}</div><section className="profile-card"><h2>RECENT DEMO ORDERS</h2>{adminOrders.length?adminOrders.slice(0,8).map(order=><div className="admin-record" key={order.id}><b>{order.id}</b><span>{order.email}</span><span>{new Date(order.created).toLocaleDateString()}</span><strong>{money(order.total)}</strong></div>):<p>Account order history is available in account management.</p>}</section><section className="profile-card"><h2>CUSTOMER ACCOUNTS</h2>{customers.length?customers.map(user=><div className="admin-record" key={user.email}><b>{user.name}</b><span>{user.email}</span><span>Mobile: {user.phone || "Not provided"}</span><span>{user.role}</span></div>):<p>No accounts registered yet.</p>}</section></main>;
}

export function AdminProductCatalogPage() {
  const { catalog, addProduct, updateProduct, deleteProduct } = useStore();
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">("checking");
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<Omit<Product, "id">>(blank());
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    checkAdmin().then(() => setAccess("allowed")).catch(() => setAccess("denied"));
  }, []);

  function start(product?: Product) {
    setEditing(product || null);
    setForm(product ? { ...product, sizes: [...product.sizes] } : blank());
    setFormOpen(true);
    setNotice("");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const slug = form.slug.trim() || form.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const product = { ...form, slug, id: editing?.id || `new-${Date.now()}` } as Product;
    setBusy(true);
    try {
      const saved = editing?.id.startsWith("p-") ? await updateCatalogProduct(product) : await createCatalogProduct(product);
      if (editing) deleteProduct(editing.id);
      addProduct(saved);
      setFormOpen(false);
      setEditing(null);
      setNotice("Product saved to the catalogue.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save product.");
    } finally { setBusy(false); }
  }

  if (access === "checking") return <main className="page-shell"><p>Checking admin access…</p></main>;
  if (access === "denied") return <main className="page-shell"><h1>ADMIN SIGN IN REQUIRED</h1><Link className="button dark" href="/login">SIGN IN</Link></main>;
  return <main className="page-shell admin-page"><Link className="button outline" href="/admin/panel">← BACK TO ADMIN PANEL</Link><p className="eyebrow">JETHU FASHION · ADMIN</p><h1>PRODUCT CATALOGUE</h1><div className="admin-toolbar"><h2>{catalog.length} PRODUCTS</h2><button className="button dark" onClick={() => start()}>+ ADD PRODUCT</button></div>
    {notice && <p className="admin-notice" role="status">{notice}</p>}
    {formOpen && <form className="admin-form" onSubmit={save}><div className="form-grid"><label>Product name<input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>Slug<input value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })}/></label><label>Category<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{["Women","Men","Accessories","Kids"].map(category => <option key={category}>{category}</option>)}</select></label><label>Price (LKR)<input required type="number" min="0" value={form.price} onChange={e => setForm({ ...form, price: Number(e.target.value) })}/></label><label>Image URL<input required type="url" value={form.image} onChange={e => setForm({ ...form, image: e.target.value })}/></label><label>Colour<input value={form.colorName} onChange={e => setForm({ ...form, colorName: e.target.value })}/></label><label>Sizes<input value={form.sizes.join(", ")} onChange={e => setForm({ ...form, sizes: e.target.value.split(",").map(size => size.trim()).filter(Boolean) })}/></label><label>Material<input value={form.material} onChange={e => setForm({ ...form, material: e.target.value })}/></label><label>Fit<input value={form.fit} onChange={e => setForm({ ...form, fit: e.target.value })}/></label><label className="wide-field">Description<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}/></label></div><div className="form-actions"><button className="button dark" disabled={busy}>{busy ? "SAVING…" : editing ? "SAVE PRODUCT" : "CREATE PRODUCT"}</button><button type="button" className="button outline" onClick={() => setFormOpen(false)}>CANCEL</button></div></form>}
    <div className="admin-list">{catalog.map(product => <article className="admin-product" key={product.id}><img src={product.image} alt=""/><div><b>{product.name}</b><small>{product.category} · {money(product.price)} · {product.sizes.join(", ")}</small></div><button className="button outline" onClick={() => start(product)}>EDIT</button><button className="delete-button" onClick={async () => { if (!window.confirm(`Delete ${product.name}?`)) return; try { if (product.id.startsWith("p-")) await deleteCatalogProduct(product.id); deleteProduct(product.id); } catch (error) { setNotice(error instanceof Error ? error.message : "Could not delete product."); } }}>DELETE</button></article>)}</div>
  </main>;
}

export function DemoCheckout() {
  const { cart, remove, pricesCheckoutEnabled } = useStore();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    if (!localStorage.getItem("jf-access-token")) {
      setSignedIn(false);
      return;
    }
    currentUser().then(() => active && setSignedIn(true)).catch(() => {
      signOut();
      if (active) setSignedIn(false);
    });
    return () => { active = false; };
  }, []);

  async function place() {
    if (!cart.length) { setMessage("Your bag is empty."); return; }
    try {
      await createOrder(cart.map(l => ({ id:l.product.id, name:l.product.name, price:l.product.price, quantity:l.quantity, image:l.product.image, category:l.product.category, size:l.size })));
      cart.forEach(l => remove(l.product.id, l.size));
      setMessage("Demo purchase recorded. No payment was processed.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "The order could not be saved."); }
  }

  if (signedIn === null) return <main className="page-shell"><p role="status">Checking your account…</p></main>;
  if (!pricesCheckoutEnabled) return <main className="page-shell"><h1>Checkout is currently unavailable</h1><p>Please check back later.</p><Link href="/">Continue shopping</Link></main>;
  if (!signedIn) return <main className="checkout-gate" aria-label="Sign in required to checkout">
    <section className="checkout-gate-card" role="dialog" aria-modal="true" aria-labelledby="checkout-gate-title">
      <p className="eyebrow">JETHU FASHION · CHECKOUT</p>
      <h1 id="checkout-gate-title">Sign in to continue</h1>
      <p>Sign in or create an account to checkout and keep track of your order.</p>
      <div className="checkout-gate-actions">
        <Link className="button dark" href="/login?next=%2Fcollections%2Fcheckout">SIGN IN</Link>
        <Link className="button outline" href="/signup?next=%2Fcollections%2Fcheckout">SIGN UP</Link>
        <Link className="checkout-home-link" href="/">GO BACK TO HOME</Link>
      </div>
    </section>
  </main>;
  return <main className="page-shell"><p className="eyebrow">DEMONSTRATION ONLY</p><h1>CHECKOUT</h1><div className="empty-state"><p>Record a sample order in your local profile. No real payment or delivery will be made.</p><button className="button dark" onClick={place}>PLACE DEMO ORDER</button><p>{message}</p><Link href="/account">Go to profile</Link></div></main>;
}
