(() => {
  function saved(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }
  const products = saved("jf-products").filter(item => item && typeof item.name === "string" && typeof item.category === "string");
  const count = saved("jf-cart").reduce((total, line) => total + (Number.isFinite(line?.quantity) && line.quantity > 0 ? line.quantity : 0), 0);
  document.getElementById("bag").textContent = `${count} ${count === 1 ? "piece" : "pieces"} in your saved bag`;
  if (location.pathname !== "/offline.html") document.getElementById("retry").href = location.pathname + location.search;
  const container = document.getElementById("catalogue");
  function text(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
  }
  function render(query = "") {
    const matching = products.filter(product => `${product.name} ${product.category}`.toLowerCase().includes(query.toLowerCase()));
    document.getElementById("count").textContent = products.length ? `${matching.length} saved pieces` : "No catalogue saved yet. Visit the store with a connection first.";
    container.replaceChildren(...matching.map(product => {
      const card = document.createElement("article");
      const image = document.createElement("img");
      image.alt = product.name;
      image.width = 640;
      image.height = 853;
      image.loading = "lazy";
      image.decoding = "async";
      image.src = "/icons/icon-512.png";
      // Only use an already cached image: browsing offline never queues remote calls.
      if ("caches" in window && typeof product.image === "string") {
        const url = new URL("/_next/image", location.origin);
        url.search = new URLSearchParams({ url: product.image, w: "640", q: "75" }).toString();
        caches.match(url.href).then(response => {
          if (response) image.src = url.href;
        }).catch(() => {});
      }
      card.append(image, text("h3", product.name), text("p", product.category));
      const details = document.createElement("details");
      details.append(text("summary", "View saved details"), text("p", product.description || "Details available when you reconnect."));
      card.append(details);
      return card;
    }));
  }
  document.getElementById("search").addEventListener("input", event => render(event.target.value));
  window.addEventListener("online", () => {
    document.getElementById("connection").textContent = "Your device is connected again. Try the store to see the latest collections.";
  });
  render();
})();
