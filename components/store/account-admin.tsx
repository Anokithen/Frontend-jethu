"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { appendProductImageUrl, getProductImages, money, menProductTypes, womenProductTypes, type WomenProductType, type Product } from "@/lib/catalog";
import { effectivePrice, isDiscountPercent } from "@/lib/store-data";
import { useStore } from "./store-context";
import { HeroImageSettings } from "./hero-image-settings";
import { SeasonalEffectSettings } from "./seasonal-effect-settings";
import { ImageUploadField } from "./image-upload-field";
import { ApiError, getAccessToken, checkAdmin, createCatalogProduct, currentUser, deleteCatalogProduct, listUsers, listAdminOrders, signOut, updateCatalogProduct, getMyOrders, getUserActivity, setUserBanned, createOrder, savePricesCheckoutEnabled, type AuthUser } from "@/lib/auth";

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
  const [orders, setOrders] = useState<Purchase[]>([]);
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      setChecking(true);
      setMessage("");
      if (!getAccessToken()) { setChecking(false); return; }
      try {
        const user = await currentUser();
        if (!active) return;
        setCustomer(user);
        if (user.role === "customer") {
          const rows = await getMyOrders();
          if (active) setOrders(rows as Purchase[]);
        }
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) { signOut(); setCustomer(null); setOrders([]); }
        else setMessage("Your account could not be loaded. Check your connection and try again.");
      } finally { if (active) setChecking(false); }
    });
    return () => { active = false; };
  }, [retry]);
  const mine = orders;
  const totals = useMemo(() => mine.flatMap(o => o.lines).reduce((out, line) => { if(line.category) out[line.category] = (out[line.category] || 0) + line.quantity; return out; }, {} as Record<string, number>), [mine]);
  function logout() { signOut(); setCustomer(null); }
  if (checking) return <main className="page-shell"><p role="status">Loading your account…</p></main>;
  return <main className="page-shell account-page">{message && <p role="alert">{message} <button className="text-button" onClick={()=>setRetry(value=>value+1)}>Try again</button></p>}<p className="eyebrow">JETHU FASHION · ACCOUNT</p>{!customer ? <><h1>YOUR ACCOUNT</h1><p className="local-note">Sign in to view your profile, wishlist activity, and order history.</p><Link href="/login" className="button dark">SIGN IN</Link><p className="auth-switch"><Link href="/signup">Create an account</Link></p></> : <><h1>{"WELCOME, " + customer.name.toUpperCase()}</h1><div className="profile-toolbar"><div><b>{customer.email}</b><p>{customer.role === "admin" ? "Administrator" : mine.length + " recorded orders"}</p></div><button className="button outline" onClick={logout}>LOG OUT</button></div>{customer.role==="admin" ? <section className="profile-card admin-profile"><h2>ADMIN CONTROL CENTER</h2><p>Manage the store catalogue and registered accounts.</p><Link href="/admin/panel" className="button dark">OPEN ADMIN DASHBOARD</Link></section> : <div className="account-panels"><section className="profile-card"><h2>YOUR PURCHASES</h2>{mine.length ? mine.map(order=><article className="purchase-record" key={order.id}><b>Order {order.id}</b><span>{new Date(order.created).toLocaleDateString()}</span><strong>{money(order.total)}</strong><p>{order.lines.map(line=>line.name+(line.size?` · ${line.size}`:"")+" × "+line.quantity).join(" · ")}</p></article>) : <p>No purchases recorded yet.</p>}</section><section className="profile-card"><h2>YOUR STYLE</h2><p>Items in your wishlist: <b>{wishlist.length}</b></p><p>Items currently in your bag: <b>{cart.reduce((n,l)=>n+l.quantity,0)}</b></p><div className="interest-grid">{["Women","Men","Accessories","Kids"].map(category=><div key={category}><b>{category}</b><span>{totals[category] || 0} items purchased</span></div>)}</div></section><Link href="/collections/new-in" className="button dark">CONTINUE SHOPPING</Link></div>}</>}<p className="admin-access"><Link href="/">Back to home</Link></p></main>;
}

export function AdminAccountsPage() {
  const [users,setUsers]=useState<AuthUser[]>([]); const [access,setAccess]=useState<"checking"|"allowed"|"denied">("checking");
  const [selected,setSelected]=useState<number|null>(null); const [activityErrors,setActivityErrors]=useState<Record<number,string>>({}); const [activity,setActivity]=useState<Record<number,Awaited<ReturnType<typeof getUserActivity>>>>({}); const [notice,setNotice]=useState("");
  useEffect(()=>{let active=true;checkAdmin().then(()=>listUsers()).then(rows=>{if(active){setUsers(rows);setAccess("allowed");}}).catch(()=>active&&setAccess("denied"));return()=>{active=false};},[]);
  async function showActivity(id:number,retry=false){if(selected===id&&!retry){setSelected(null);return;}setSelected(id);setNotice("");setActivityErrors(old=>({...old,[id]:""}));if(!activity[id])try{const result=await getUserActivity(id);setActivity(old=>({...old,[id]:result}));}catch(error){setActivityErrors(old=>({...old,[id]:error instanceof Error?error.message:"Could not load account activity."}));}}
  async function toggleBan(user:AuthUser){try{const saved=await setUserBanned(user.id,!user.is_banned);setUsers(rows=>rows.map(row=>row.id===user.id?saved:row));setActivity(old=>old[user.id]?({...old,[user.id]:{...old[user.id],user:saved}}):old);setNotice(saved.is_banned?"Account access suspended.":"Account access restored.");}catch(error){setNotice(error instanceof Error?error.message:"Could not update account access.");}}
  if(access==="checking")return <main className="page-shell"><p>Checking admin access…</p></main>;
  if(access==="denied")return <main className="page-shell"><h1>ADMIN SIGN IN REQUIRED</h1><Link className="button dark" href="/login">SIGN IN</Link></main>;
  return <main className="page-shell admin-page"><p className="eyebrow">JETHU FASHION · ADMIN</p><h1>CUSTOMER ACCOUNTS</h1><p className="local-note">Review each customer’s saved wishlist and order history. Account suspension immediately revokes existing sessions.</p><div className="admin-toolbar"><h2>{users.length} ACCOUNTS</h2><Link className="button outline" href="/admin/panel">BACK TO DASHBOARD</Link></div>{notice&&<p className="admin-notice" role="status">{notice}</p>}<div className="account-admin-list">{users.map(user=><article className="profile-card account-admin-card" key={user.id}><div className="account-admin-heading"><div><h2>{user.name}</h2><p>{user.email}</p><p>Mobile: {user.phone || "Not provided"}</p><small>{user.role} · Joined {user.created_at?new Date(user.created_at).toLocaleDateString():"date unavailable"} · {user.is_banned?"Suspended":"Active"}</small></div><div className="account-admin-actions"><button className="button outline" onClick={()=>void showActivity(user.id)}>{selected===user.id?"HIDE ACTIVITY":"VIEW ACTIVITY"}</button>{user.role!=="admin"&&<button className={user.is_banned?"button dark":"button danger"} onClick={()=>void toggleBan(user)}>{user.is_banned?"RESTORE ACCESS":"SUSPEND ACCOUNT"}</button>}</div></div>{selected===user.id&&<div className="account-activity">{!activity[user.id]?activityErrors[user.id]?<p role="alert">{activityErrors[user.id]} <button className="text-button" onClick={()=>void showActivity(user.id,true)}>Try again</button></p>:<p>Loading account activity…</p>:<><section><h3>WISHLIST · {activity[user.id].wishlist.length}</h3>{activity[user.id].wishlist.length?<div className="account-wishlist-grid">{activity[user.id].wishlist.map((product,index)=><div className="account-wishlist-item" key={String(product.id||index)}>{product.image&&<img src={product.image} alt=""/>}<span>{product.name||"Saved product"}</span></div>)}</div>:<p>No saved wishlist items.</p>}</section><section><h3>ORDER HISTORY · {activity[user.id].orders.length}</h3>{activity[user.id].orders.length?activity[user.id].orders.map(order=><div className="admin-record" key={order.id}><b>{order.id}</b><span>{new Date(order.created).toLocaleDateString()}</span><span>{order.lines.map(line=>`${line.name}${line.size?` · ${line.size}`:""} × ${line.quantity}`).join(" · ")}</span><strong>{money(order.total)}</strong></div>):<p>No purchases recorded.</p>}</section></>}</div>}</article>)}</div>{!users.length&&<p>No accounts yet.</p>}<p className="admin-access"><Link href="/">Back to home</Link></p></main>;
}

type ProductDraft = Omit<Product, "id" | "price" | "discountPercent" | "sku"> & { price: string; discountPercent: string; sku: string };
const blank = (): ProductDraft => ({ slug:"", sku:"", name:"", category:"Women", productType:"", price:"0", discountPercent:"", image:"", images:[], color:"#c9ad6a", colorName:"Gold", sizes:[], isNew:true, description:"", material:"", fit:"Regular" });
const MOBILE_CATALOG_QUERY = "(max-width: 700px)";
const MOBILE_CATALOG_PAGE_SIZE = 10;
const DESKTOP_CATALOG_PAGE_SIZE = 21;
const ALL_CATEGORIES = "All categories";
const adminCategories = ["Women", "Men", "Accessories", "Kids"];

function matchesProductSearch(product: Product, query: string) {
  return product.name.toLowerCase().includes(query) || Boolean(product.sku?.toLowerCase().includes(query));
}

function filterAdminCatalog(catalog: Product[], category: string, query: string) {
  return catalog.filter(product =>
    (category === ALL_CATEGORIES || product.category === category) && matchesProductSearch(product, query)
  ).sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id));
}
export function AdminPage() {
  const { catalog, settingsLoaded, pricesCheckoutEnabled, setPricesCheckoutEnabled } = useStore();
  const [access, setAccess] = useState<"checking"|"allowed"|"denied">("checking");
  const [adminOrders, setAdminOrders] = useState<Purchase[]>([]); const [customers, setCustomers] = useState<Customer[]>([]);
  const [savingCommerceSetting, setSavingCommerceSetting] = useState(false); const [commerceNotice, setCommerceNotice] = useState("");
  useEffect(() => { let active=true; checkAdmin().then(async()=>{const [users,orders]=await Promise.all([listUsers(),listAdminOrders()]);if(active){setCustomers(users);setAdminOrders(orders as Purchase[]);setAccess("allowed");}}).catch(()=>{if(active)setAccess("denied");}); return ()=>{active=false}; }, []);
  if(access==="checking") return <main className="page-shell"><p>Checking admin access…</p></main>;
  if(access==="denied") return <main className="page-shell"><p className="eyebrow">ADMIN AREA</p><h1>ADMIN SIGN IN REQUIRED</h1><p className="local-note">Sign in with an administrator account to open store management.</p><Link className="button dark" href="/account">SIGN IN</Link></main>;
  return <main className="page-shell admin-page"><p className="eyebrow">JETHU FASHION · ADMIN</p><h1>STORE CONTROL CENTER</h1><p className="local-note">New and edited products are saved to the backend and shown across the storefront. New products are marked as new arrivals by default. Orders are recorded per customer account.</p><div className="admin-stats"><Link href="/admin/products" className="admin-stat-link"><b>{catalog.length}</b><span>Products · manage catalogue</span></Link><Link href="/admin/accounts" className="admin-stat-link"><b>{customers.length}</b><span>Accounts · manage</span></Link><div><b>{adminOrders.length}</b><span>Demo orders</span></div><div><b>{money(adminOrders.reduce((sum,o)=>sum+o.total,0))}</b><span>Demo revenue</span></div></div><div className="dashboard-grid"><section className="profile-card commerce-visibility-admin"><div className="admin-store-controls"><h2>GOD Button</h2><nav aria-label="Admin account and storefront"><Link className="button outline" href="/">BACK TO HOME</Link><Link className="button outline" href="/account">MY ACCOUNT</Link></nav></div><p>Control whether visitors can see product prices, delivery options and details, and access checkout across the website.</p><button type="button" className={pricesCheckoutEnabled ? "button dark" : "button outline"} disabled={savingCommerceSetting || !settingsLoaded} aria-pressed={pricesCheckoutEnabled} onClick={async()=>{const next=!pricesCheckoutEnabled;setSavingCommerceSetting(true);setCommerceNotice("");try{const saved=await savePricesCheckoutEnabled(next);setPricesCheckoutEnabled(saved);setCommerceNotice(saved?"Product prices, delivery details and checkout are visible.":"Product prices, delivery details and checkout are hidden from visitors.");}catch(error){setCommerceNotice(error instanceof Error?error.message:"Could not update the store setting.");}finally{setSavingCommerceSetting(false);}}}>{savingCommerceSetting?"SAVING…":pricesCheckoutEnabled?"GOD Button · ON":"GOD Button · OFF"}</button>{commerceNotice&&<p className="admin-notice" role="status">{commerceNotice}</p>}</section><SalesAreaChart orders={adminOrders}/><SeasonalEffectSettings/><HeroImageSettings/><div className="dashboard-records"><section className="profile-card"><h2>RECENT DEMO ORDERS</h2>{adminOrders.length?adminOrders.slice(0,8).map(order=><div className="admin-record" key={order.id}><b>{order.id}</b><span>{order.email}</span><span>{new Date(order.created).toLocaleDateString()}</span><strong>{money(order.total)}</strong></div>):<p>Account order history is available in account management.</p>}</section><section className="profile-card"><h2>CUSTOMER ACCOUNTS</h2>{customers.length?customers.map(user=><div className="admin-record" key={user.email}><b>{user.name}</b><span>{user.email}</span><span>Mobile: {user.phone || "Not provided"}</span><span>{user.role}</span></div>):<p>No accounts registered yet.</p>}</section></div></div></main>;
}

export function AdminProductCatalogPage() {
  const { catalog, catalogLoading, catalogError, refreshCatalog, addProduct, updateProduct, deleteProduct } = useStore();
  const [access, setAccess] = useState<"checking" | "allowed" | "denied">("checking");
  const [category, setCategory] = useState(ALL_CATEGORIES);
  const [search, setSearch] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const [pageAnchor, setPageAnchor] = useState(0);
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ProductDraft>(blank);
  const [draftPhotoUrl, setDraftPhotoUrl] = useState("");
  const [sizesDraft, setSizesDraft] = useState("");
  const sizes = useMemo(() => [...new Set(sizesDraft.split(",").map(size => size.trim()).filter(Boolean))], [sizesDraft]);
  const [sizeEntryType, setSizeEntryType] = useState("number");
  const [sizeNumber, setSizeNumber] = useState("");
  const [sizeRangeEnd, setSizeRangeEnd] = useState("");
  const [sizeNotice, setSizeNotice] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const saving = useRef(false);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const catalogHeading = useRef<HTMLHeadingElement>(null);
  const query = search.trim().toLowerCase();
  const filteredCatalog = useMemo(() => filterAdminCatalog(catalog, category, query), [catalog, category, query]);
  const catalogReady = !catalogLoading && !catalogError;
  const pageSize = isMobile ? MOBILE_CATALOG_PAGE_SIZE : DESKTOP_CATALOG_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(filteredCatalog.length / pageSize));
  // Anchor by product position so a viewport change keeps that product in view.
  const currentPage = Math.min(Math.floor(pageAnchor / pageSize) + 1, pageCount);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleProducts = filteredCatalog.slice(pageStart, pageStart + pageSize);
  const price = Number(form.price);
  const validPrice = !!form.price.trim() && Number.isInteger(price) && price >= 0 && price <= 100_000_000;
  const discountInput = form.discountPercent.trim();
  const discountPercent = Number(discountInput);
  const validDiscount = /^\d*$/.test(discountInput) && isDiscountPercent(discountPercent);
  const legacyWithoutType = editing?.category === "Women" && !editing.productType && form.category === editing.category && !form.productType;

  useEffect(() => {
    checkAdmin().then(() => setAccess("allowed")).catch(() => setAccess("denied"));
  }, []);

  useEffect(() => {
    const viewport = window.matchMedia(MOBILE_CATALOG_QUERY);
    const update = () => setIsMobile(viewport.matches);
    viewport.addEventListener("change", update);
    update();
    return () => viewport.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (formOpen) formHeading.current?.focus();
  }, [formOpen, editing]);

  function start(product?: Product) {
    if (busy || imageBusy) return;
    setEditing(product || null);
    setForm(product ? { ...product, sku: product.sku ?? "", price: String(product.price), discountPercent: product.discountPercent ? String(product.discountPercent) : "", images: getProductImages(product) } : blank());
    setDraftPhotoUrl("");
    setSizesDraft(product?.sizes.join(", ") ?? "");
    setSizeEntryType("number");
    setSizeNumber("");
    setSizeRangeEnd("");
    setSizeNotice("");
    setFormOpen(true);
    setNotice("");
    formHeading.current?.focus();
  }

  function changePage(nextPage: number) {
    setPageAnchor((nextPage - 1) * pageSize);
    catalogHeading.current?.focus();
  }

  function updateDraft(changes: Partial<ProductDraft>) {
    setForm(current => ({ ...current, ...changes }));
  }

  function pendingSize() {
    const first = sizeNumber.trim();
    const last = sizeRangeEnd.trim();
    if (!first && !last) return null;
    const validNumber = (value: string) => /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value));
    if (!validNumber(first) || (sizeEntryType === "range" && !validNumber(last))) {
      throw new Error(sizeEntryType === "range" ? "Enter both numbers for the range." : "Enter a valid size number.");
    }
    if (sizeEntryType === "range" && Number(last) <= Number(first)) throw new Error("The end size must be greater than the start size.");
    const size = sizeEntryType === "range" ? `${first}-${last}` : first;
    if (size.length > 30) throw new Error("A size can contain up to 30 characters.");
    return size;
  }

  function addSize() {
    if (busy || imageBusy) return;
    try {
      const size = pendingSize();
      if (!size) throw new Error("Enter a size number or range.");
      if (sizes.includes(size)) throw new Error("This size is already in the list.");
      if (sizes.length >= 20) throw new Error("A product can have up to 20 sizes.");
      setSizesDraft([...sizes, size].join(", "));
      setSizeNumber("");
      setSizeRangeEnd("");
      setSizeNotice("");
    } catch (error) {
      setSizeNotice(error instanceof Error ? error.message : "Could not add the size.");
    }
  }

  function sizeKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") { event.preventDefault(); addSize(); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || imageBusy || saving.current) return;
    setNotice("");
    const name = form.name.trim();
    if (!name) { setNotice("Enter a product name."); return; }
    if (form.category === "Women" && !legacyWithoutType && !womenProductTypes.includes(form.productType as WomenProductType)) {
      setNotice("Choose a clothing type for this women's product.");
      return;
    }
    if (!validPrice) { setNotice("Enter a whole-number price between 0 and 100,000,000 LKR."); return; }
    if (!validDiscount) { setNotice("Enter a whole-number discount between 0 and 100%."); return; }
    const sku = form.sku.trim();
    if (sku && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(sku)) {
      setNotice("SKU must start with a letter or number and use up to 64 letters, numbers, dots, hyphens, or underscores.");
      return;
    }
    const slug = form.slug.trim() || editing?.slug || "";
    if (slug === "." || slug === ".." || /[/\\\u0000-\u001f]/.test(slug) || slug.length > 160) { setNotice("Enter a slug of 1–160 characters without slashes."); return; }
    let product: Omit<Product, "id">;
    try {
      const size = pendingSize();
      const availableSizes = size && !sizes.includes(size) ? [...sizes, size] : sizes;
      if ((!availableSizes.length && editing?.sizes.length !== 0) || availableSizes.length > 20 || availableSizes.some(item => item.length > 30)) {
        throw new Error("Add 1–20 available sizes, up to 30 characters each.");
      }
      const gallery = getProductImages(form);
      const images = draftPhotoUrl.trim() ? appendProductImageUrl(gallery, draftPhotoUrl) : gallery;
      if (!images.length) throw new Error("Add at least one product photo before saving.");
      product = {
        ...form, name, price, discountPercent, slug, sku: sku ? sku.toUpperCase() : null, images, image: images[0].url, sizes: availableSizes,
        productType: legacyWithoutType ? undefined : ["Women", "Men"].includes(form.category) ? form.productType || null : null,
      };
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Check the product details and try again.");
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const saved = editing ? await updateCatalogProduct({ ...product, id: editing.id }) : await createCatalogProduct(product);
      if (editing) updateProduct(saved);
      else addProduct(saved);
      const nextCategory = category === ALL_CATEGORIES ? category : saved.category;
      const nextQuery = matchesProductSearch(saved, query) ? query : "";
      setCategory(nextCategory);
      if (nextQuery !== query) setSearch("");
      const updatedCatalog = [...catalog.filter(item => item.id !== saved.id), saved];
      const savedIndex = filterAdminCatalog(updatedCatalog, nextCategory, nextQuery).findIndex(item => item.id === saved.id);
      setPageAnchor(Math.max(0, savedIndex));
      setFormOpen(false);
      setEditing(null);
      setNotice("Product saved to the catalogue.");
      catalogHeading.current?.focus();
    } catch (error) {
      setNotice(error instanceof ApiError && error.code === "slug_exists" && slug
        ? `The slug “${slug}” is already in use. Enter a different slug and save again.`
        : error instanceof Error ? error.message : "Could not save product.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function removeProduct(product: Product) {
    if (busy || imageBusy || !window.confirm(`Delete ${product.name}?`)) return;
    setBusy(true);
    setNotice("");
    try {
      await deleteCatalogProduct(product.id);
      deleteProduct(product.id);
      setPageAnchor(anchor => Math.min(anchor, Math.max(0, filteredCatalog.length - 2)));
      if (editing?.id === product.id) {
        setFormOpen(false);
        setEditing(null);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not delete product.");
    } finally {
      setBusy(false);
    }
  }

  if (access === "checking") return <main className="page-shell"><p>Checking admin access…</p></main>;
  if (access === "denied") return <main className="page-shell"><h1>ADMIN SIGN IN REQUIRED</h1><Link className="button dark" href="/login">SIGN IN</Link></main>;
  return <main className="page-shell admin-page"><Link className="button outline" href="/admin/panel">← BACK TO ADMIN PANEL</Link><p className="eyebrow">JETHU FASHION · ADMIN</p><h1>PRODUCT CATALOGUE</h1>
    <div className="admin-toolbar">
      <h2 ref={catalogHeading} tabIndex={-1}>{catalogReady ? `${filteredCatalog.length} PRODUCTS` : "PRODUCTS"}</h2>
      <label className="catalog-search-label">SEARCH<input type="search" placeholder="Product name or SKU" disabled={busy} value={search} onChange={event => { setSearch(event.target.value); setPageAnchor(0); }}/></label>
      <label className="catalog-filter-label">CATEGORY<select aria-label="Filter product category" disabled={busy} value={category} onChange={event => { setCategory(event.target.value); setPageAnchor(0); }}>{[ALL_CATEGORIES, ...adminCategories].map(value => <option key={value}>{value}</option>)}</select></label>
      <button type="button" className="button dark" disabled={busy || imageBusy} onClick={() => start()}>+ ADD PRODUCT</button>
    </div>
    {catalogLoading && <p role="status">Loading catalogue…</p>}{catalogError && <p role="alert">{catalogError} <button onClick={refreshCatalog}>Try again</button></p>}{!formOpen && notice && <p className="admin-notice" role="status">{notice}</p>}
    {formOpen && <form className="admin-form" onSubmit={save} noValidate>
      <h2 ref={formHeading} tabIndex={-1}>{editing ? `Edit ${editing.name}` : "Add product"}</h2>
      <div className="form-grid">
        <label>Product name<input required maxLength={160} value={form.name} onChange={event => updateDraft({ name: event.target.value })}/></label>
        <div className="product-sku-field">
          <label>SKU (optional)<input maxLength={64} autoCapitalize="characters" spellCheck={false} aria-describedby="product-sku-help" value={form.sku} onChange={event => updateDraft({ sku: event.target.value })}/></label>
          <small id="product-sku-help">Use a unique code, such as JF-DRESS-001.</small>
        </div>
        <label>Slug (optional)<input maxLength={160} value={form.slug} onChange={event => updateDraft({ slug: event.target.value })} placeholder={editing ? editing.slug : "Generated from the product name"}/></label>
        <label>Category<select value={form.category} onChange={event => updateDraft({ category: event.target.value, productType: "" })}>
          {adminCategories.map(value => <option key={value}>{value}</option>)}
        </select></label>
        {["Women", "Men"].includes(form.category) && <label>Clothing type<select required={form.category === "Women" && !legacyWithoutType} value={form.productType ?? ""} onChange={event => updateDraft({ productType: event.target.value as Product["productType"] })}>
          <option value="" disabled={form.category === "Women" && !legacyWithoutType}>Select clothing type</option>
          {(form.category === "Women" ? womenProductTypes : menProductTypes).map(type => <option key={type} value={type}>{type}</option>)}
        </select></label>}
        <label className="product-regular-price-field">Regular price (LKR)<input required type="number" min="0" max="100000000" step="1" value={form.price} onChange={event => updateDraft({ price: event.target.value })}/></label>
        <div className="product-discount-field">
          <label>Discount (%)<input id="product-discount" inputMode="numeric" value={form.discountPercent} aria-describedby="product-discount-help" onChange={event => updateDraft({ discountPercent: event.target.value })}/></label>
          <small id="product-discount-help">Leave blank or enter 0 for no discount.</small>
          {validPrice && validDiscount && discountPercent > 0 && <output htmlFor="product-discount">Sale price {money(effectivePrice({ price, discountPercent }))}</output>}
        </div>
        <label>Swatch colour<input type="color" value={form.color} onChange={event => updateDraft({ color: event.target.value })}/></label>
        <label>Colour name<input maxLength={80} value={form.colorName} onChange={event => updateDraft({ colorName: event.target.value })}/></label>
        <fieldset className="product-sizes-field wide-field">
          <legend>Available sizes</legend>
          <div className="product-sizes-inputs">
            <label>Number format<select aria-label="Number format" disabled={busy || imageBusy} value={sizeEntryType} onChange={event => { setSizeEntryType(event.target.value); setSizeRangeEnd(""); setSizeNotice(""); }}>
              <option value="number">Single number</option>
              <option value="range">Number range</option>
            </select></label>
            <label>{sizeEntryType === "range" ? "From size" : "Size number"}<input aria-label={sizeEntryType === "range" ? "From size" : "Size number"} inputMode="decimal" placeholder="e.g. 8" disabled={busy || imageBusy} value={sizeNumber} onChange={event => { setSizeNumber(event.target.value); setSizeNotice(""); }} onKeyDown={sizeKeyDown}/></label>
            {sizeEntryType === "range" && <label>To size<input aria-label="To size" inputMode="decimal" placeholder="e.g. 12" disabled={busy || imageBusy} value={sizeRangeEnd} onChange={event => { setSizeRangeEnd(event.target.value); setSizeNotice(""); }} onKeyDown={sizeKeyDown}/></label>}
            <button type="button" className="button outline product-size-add" disabled={busy || imageBusy} onClick={addSize}>Add size</button>
          </div>
          {sizeNotice && <p role="alert">{sizeNotice}</p>}
          <label>Sizes<input aria-describedby="product-sizes-help" placeholder="e.g. 8, 10, 8-12 or S, M, L" disabled={busy || imageBusy} value={sizesDraft} onChange={event => { setSizesDraft(event.target.value); setSizeNotice(""); }}/></label>
          <p id="product-sizes-help">Use Add size to enter more sizes, or type a comma-separated list. A completed size or range is included when you save.</p>
          {sizes.length > 0 && <div className="product-sizes-preview" aria-label="Size preview"><span>Customer size options</span>{sizes.map(size => <span className="product-size-chip" key={size}>{size}<button type="button" aria-label={`Remove size ${size}`} disabled={busy || imageBusy} onClick={() => { setSizesDraft(sizes.filter(item => item !== size).join(", ")); setSizeNotice(""); }}>×</button></span>)}</div>}
        </fieldset>
        <label>Material<input maxLength={120} value={form.material} onChange={event => updateDraft({ material: event.target.value })}/></label>
        <label>Fit<input maxLength={80} value={form.fit} onChange={event => updateDraft({ fit: event.target.value })}/></label>
        <label className="wide-field">Description<textarea maxLength={5000} value={form.description} onChange={event => updateDraft({ description: event.target.value })}/></label>
        <label>New arrival<input type="checkbox" checked={!!form.isNew} onChange={event => updateDraft({ isNew: event.target.checked })}/></label>
        <label>Best seller<input type="checkbox" checked={!!form.bestSeller} onChange={event => updateDraft({ bestSeller: event.target.checked })}/></label>
        <ImageUploadField
          value={form.images ?? getProductImages(form)}
          onChange={images => updateDraft({ images, image: images[0]?.url ?? "" })}
          draftUrl={draftPhotoUrl}
          onDraftUrlChange={setDraftPhotoUrl}
          disabled={busy}
          onBusyChange={setImageBusy}
        />
      </div>
      {notice && <p className="admin-notice" role="alert">{notice}</p>}
      <div className="form-actions">
        <button type="submit" className="button dark" disabled={busy || imageBusy}>{busy ? "SAVING…" : imageBusy ? "FINISH PRODUCT PHOTOS" : editing ? "SAVE PRODUCT" : "CREATE PRODUCT"}</button>
        <button type="button" className="button outline" disabled={busy} onClick={() => setFormOpen(false)}>CANCEL</button>
      </div>
    </form>}
    {catalogReady && (filteredCatalog.length ? <>
      <p className="admin-page-summary" role="status">Showing {pageStart + 1}–{pageStart + visibleProducts.length} of {filteredCatalog.length}</p>
      <div className="admin-list">
        {visibleProducts.map(product => <article className="admin-product" key={product.id}>
          <img src={product.image} alt="" loading="lazy" decoding="async"/>
          <div className="admin-product-copy">
            <b><Link className="admin-product-open" href={"/admin/panel/products/" + encodeURIComponent(product.slug)}>{product.name}</Link></b>
            <small className="admin-product-sku" title={product.sku ?? undefined}>{product.sku ? `SKU ${product.sku}` : "SKU not assigned"}</small>
            <small>{product.category}{product.productType ? ` · ${product.productType}` : ""}</small>
            <small>{money(effectivePrice(product))}{product.discountPercent ? ` · ${product.discountPercent}% off` : ""}</small>
          </div>
          <div className="admin-product-actions">
            <button type="button" className="button outline" aria-label={`Edit ${product.name}`} disabled={busy || imageBusy} onClick={() => start(product)}>EDIT</button>
            <button type="button" className="delete-button" aria-label={`Delete ${product.name}`} disabled={busy || imageBusy} onClick={() => removeProduct(product)}>DELETE</button>
          </div>
        </article>)}
      </div>
      {pageCount > 1 && <nav className="admin-catalog-pagination" aria-label="Product catalogue pagination">
        <button type="button" className="button outline" disabled={currentPage === 1 || busy} onClick={() => changePage(currentPage - 1)}>Previous</button>
        <span>Page {currentPage} of {pageCount}</span>
        <button type="button" className="button outline" disabled={currentPage === pageCount || busy} onClick={() => changePage(currentPage + 1)}>Next</button>
      </nav>}
    </> : <p role="status">{search.trim() || category !== ALL_CATEGORIES ? "No products match your filters." : "The catalogue is empty."}</p>)}
  </main>;
}

export function DemoCheckout() {
  const { cart, remove, catalogLoading, refreshCatalog, pricesCheckoutEnabled, deliveryDetailsEnabled, settingsLoaded } = useStore();
  const [busy, setBusy] = useState(false);
  const placing = useRef(false);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [message, setMessage] = useState("");
  const total = cart.reduce((sum, line) => sum + effectivePrice(line.product) * line.quantity, 0);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(async () => {
      if (!active) return;
      if (!getAccessToken()) { setSignedIn(false); return; }
      try { await currentUser(); if (active) setSignedIn(true); }
      catch (error) {
        if (!active) return;
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) signOut();
        setSignedIn(false);
        setMessage(error instanceof Error ? error.message : "Could not check your account.");
      }
    });
    return () => { active = false; };
  }, []);

  async function place() {
    if (placing.current || catalogLoading || !pricesCheckoutEnabled || !deliveryDetailsEnabled) return;
    if (!cart.length) { setMessage("Your bag is empty."); return; }
    placing.current = true;
    setBusy(true);
    setMessage("");
    try {
      await createOrder(cart.map(({ product, quantity, size }) => ({ id: product.id, quantity, size, expectedPrice: effectivePrice(product) })));
      cart.forEach(l => remove(l.product.id, l.size));
      setMessage("Demo purchase recorded. No payment was processed.");
    } catch (error) {
      if (error instanceof ApiError && error.code === "order_price_changed") refreshCatalog();
      setMessage(error instanceof Error ? error.message : "The order could not be saved.");
    } finally { placing.current = false; setBusy(false); }
  }

  if (signedIn === null || !settingsLoaded) return <main className="page-shell"><p role="status">Checking your account…</p></main>;
  if (!pricesCheckoutEnabled || !deliveryDetailsEnabled) return <main className="page-shell"><h1>Checkout is currently unavailable</h1><p>Please check back later.</p><Link href="/">Continue shopping</Link></main>;
  if (!signedIn) return <main className="checkout-gate" aria-label="Sign in required to checkout">
    <section className="checkout-gate-card" aria-labelledby="checkout-gate-title">
      <p className="eyebrow">JETHU FASHION · CHECKOUT</p>
      <h1 id="checkout-gate-title">Sign in to continue</h1>
      <p>Sign in or create an account to checkout and keep track of your order.</p>{message && <p role="alert">{message}</p>}
      <div className="checkout-gate-actions">
        <Link className="button dark" href="/login?next=%2Fcollections%2Fcheckout">SIGN IN</Link>
        <Link className="button outline" href="/signup?next=%2Fcollections%2Fcheckout">SIGN UP</Link>
        <Link className="checkout-home-link" href="/">GO BACK TO HOME</Link>
      </div>
    </section>
  </main>;
  return <main className="page-shell"><p className="eyebrow">DEMONSTRATION ONLY</p><h1>CHECKOUT</h1><div className="empty-state"><p>Record a sample order in your account. No real payment or delivery will be made.</p>{cart.length > 0 && <p>Order total <strong>{money(total)}</strong></p>}<button className="button dark" disabled={busy || catalogLoading || !cart.length} onClick={place}>{busy ? "SAVING ORDER…" : "PLACE DEMO ORDER"}</button>{!cart.length && <p>Your bag is empty.</p>}<p role="status">{message}</p><Link href="/account">Go to profile</Link></div></main>;
}
