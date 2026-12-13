export const womenProductTypes = ["Saree", "Top", "Salwar", "Modern Dress", "Frock", "Skirt", "Blouses", "T-shirt", "Jeans"] as const;
export const menProductTypes = ["Shirt", "T-shirt"] as const;
export type WomenProductType = typeof womenProductTypes[number];
export type ProductImage = { url: string; label: string };
export const MAX_PRODUCT_IMAGES = 10;
export const productImageViews = ["Product view", "Front", "Back", "Left side", "Right side", "Detail"] as const;

export type Product = {
  id: string; slug: string; name: string; category: string; price: number; image: string; images?: ProductImage[];
  discountPercent?: number; sku?: string | null;
  color: string; colorName: string; sizes: string[]; isNew?: boolean; bestSeller?: boolean;
  description: string; material: string; fit: string; productType?: WomenProductType | typeof menProductTypes[number] | "" | null; createdAt?: string | null;
};

export function decodeProductSlug(slug: string): string {
  // Next.js route params are URL-encoded. Decode once to preserve literal % escapes in saved slugs.
  try { return decodeURIComponent(slug); } catch { return slug; }
}

export function getProductImages(product: Pick<Product, "image" | "images">): ProductImage[] {
  const images = Array.isArray(product.images) ? product.images.filter(item => item && typeof item.url === "string" && item.url) : [];
  return images.length ? images.map(item => ({ url: item.url, label: item.label?.trim() || "Product view" })) : product.image ? [{ url: product.image, label: "Product view" }] : [];
}

export function appendProductImageUrl(images: ProductImage[], draftUrl: string): ProductImage[] {
  const url = draftUrl.trim();
  if (images.length >= MAX_PRODUCT_IMAGES) throw new Error("You can add up to 10 product photos.");
  try {
    const parsed = new URL(url);
    if (!/^https?:\/\//i.test(url) || parsed.username || parsed.password || url.length > 2048 || /\s/.test(url)) throw new Error();
  } catch {
    throw new Error("Enter a valid HTTP or HTTPS image URL, up to 2048 characters.");
  }
  if (images.some(photo => photo.url === url)) throw new Error("This photo is already in the product gallery.");
  return [...images, { url, label: "Product view" }];
}

const photo = (id: string, width = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`;

// Development catalogue. Images are editorial placeholders and should be replaced with verified product photography.
export const products: Product[] = [
  { id:"p1", slug:"linen-shirt", name:"Linen Shirt", category:"Women", productType:"Top", price:4900, image:photo("photo-1598554747436-c9293d6a588f"), color:"#ded5c5", colorName:"Oat", sizes:["S","M","L","XL"], isNew:true, description:"An easy, airy layer cut from a softly textured linen blend. Designed to move effortlessly from slow mornings to late afternoons.", material:"Linen blend", fit:"Relaxed" },
  { id:"p2", slug:"relaxed-tee", name:"Relaxed Tee", category:"Men", productType:"T-shirt", price:2900, image:photo("photo-1521572163474-6864f9cf17ab"), color:"#e8e5df", colorName:"Soft white", sizes:["S","M","L","XL","XXL"], isNew:true, description:"A considered everyday tee with a clean neckline and a little extra room through the body.", material:"Cotton", fit:"Relaxed" },
  { id:"p3", slug:"midi-dress", name:"Midi Dress", category:"Women", productType:"Modern Dress", price:6500, image:photo("photo-1539008835657-9e8e9680c956"), color:"#a58b79", colorName:"Clay", sizes:["XS","S","M","L"], bestSeller:true, description:"A softly shaped midi with considered proportions and an easy drape for day to evening.", material:"Cotton blend", fit:"Regular" },
  { id:"p4", slug:"wide-leg-pant", name:"Wide-Leg Pant", category:"Women", price:5200, image:photo("photo-1594633312681-425c7b97ccd1"), color:"#b3a18e", colorName:"Stone", sizes:["XS","S","M","L","XL"], bestSeller:true, description:"A fluid wide-leg silhouette with a comfortable high rise. The pair that makes getting dressed simple.", material:"Cotton blend", fit:"Relaxed" },
  { id:"p5", slug:"relaxed-linen-shirt", name:"Relaxed Linen Shirt", category:"Men", productType:"Shirt", price:5900, image:photo("photo-1603252110481-7ba873bf42ab"), color:"#808878", colorName:"Sage", sizes:["S","M","L","XL"], isNew:true, description:"A lightweight linen blend shirt with a relaxed shape and thoughtful everyday details.", material:"Linen blend", fit:"Relaxed" },
  { id:"p6", slug:"everyday-cotton-tee", name:"Everyday Cotton Tee", category:"Women", productType:"T-shirt", price:2900, image:photo("photo-1503342217505-b0a15ec3261c"), color:"#414441", colorName:"Charcoal", sizes:["XS","S","M","L","XL"], isNew:true, description:"A dependable cotton tee with a flattering, easy fit. Made for repeat wear.", material:"Cotton", fit:"Regular" },
  { id:"p7", slug:"crossbody-bag", name:"Everyday Crossbody", category:"Accessories", price:3900, image:photo("photo-1584917865442-de89df76afd3"), color:"#665446", colorName:"Cocoa", sizes:["One size"], bestSeller:true, description:"A compact everyday bag with room for the things you reach for most.", material:"Vegan leather", fit:"One size" },
  { id:"p8", slug:"classic-shirt", name:"Classic Cotton Shirt", category:"Men", productType:"Shirt", price:4500, image:photo("photo-1598033129183-c4f50c736f10"), color:"#d8d4ca", colorName:"Ecru", sizes:["S","M","L","XL","XXL"], description:"A crisp, versatile shirt in breathable cotton, finished for everyday wear.", material:"Cotton", fit:"Regular" },
  { id:"p9", slug:"kids-cotton-tee", name:"Kids Cotton Tee", category:"Kids", price:1900, image:photo("photo-1503919005314-30d93d07d823"), color:"#e8e5df", colorName:"Soft white", sizes:["2Y","4Y","6Y","8Y"], isNew:true, description:"A soft everyday cotton tee with an easy fit for play and weekends.", material:"Cotton", fit:"Relaxed" },
  { id:"p10", slug:"kids-everyday-dress", name:"Kids Everyday Dress", category:"Kids", price:3200, image:photo("photo-1519238263530-99bdd11df2ea"), color:"#d7b2a6", colorName:"Rose", sizes:["2Y","4Y","6Y","8Y"], bestSeller:true, description:"A comfortable, easy-wearing dress made for family outings and everyday adventures.", material:"Cotton blend", fit:"Regular" },
];

export const money = (value: number) => `Rs. ${value.toLocaleString("en-LK")}`;
export const categories = ["Women", "Men", "Accessories", "Kids", "New In", "Best Sellers", "Sale"];
