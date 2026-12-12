"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
const LocationPin = dynamic(
  () => import("./road-map").then((m) => m.LocationPin),
  { ssr: false },
);
import { useSearchParams, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import {
  Store,
  Phone,
  MessageCircle,
  MapPin,
  Clock,
  Star,
  ShieldCheck,
} from "lucide-react";
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithCustomToken,
  signOut,
  type ConfirmationResult,
} from "firebase/auth";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { getMessaging, getToken, isSupported } from "firebase/messaging";
import { auth, configured } from "../lib/firebase";
import {
  ApiError,
  api,
  useData,
  useTask,
  useSession,
  useText,
  type Place,
  rupees,
} from "../lib/client";
import {
  Field,
  Feedback,
  Gate,
  PlacePicker,
  Results,
  SearchBox,
} from "./fields";
import { Button } from "./ui/button";
import { stateLabel } from "../lib/labels";
import { categories } from "./app";
const catalog = [
  ["automotive", "Automotive parts", "वाहन पुर्ज़े"],
  ["electronics", "Electronics", "इलेक्ट्रॉनिक्स"],
  ["furniture", "Furniture", "फ़र्नीचर"],
  ["food", "Food", "भोजन"],
  ["footwear", "Footwear", "जूते"],
  ["stationery", "Stationery", "स्टेशनरी"],
  ["medical", "Medical store", "दवा की दुकान"],
  ["general", "General merchandise", "अन्य सामान"],
] as const;
export function Bazaar() {
  const t = useText(),
    params = useSearchParams(),
    [term, set] = useState(params.get("q") || ""),
    [category, choose] = useState(params.get("category") || ""),
    [hub, setHub] = useState(""),
    [open, setOpen] = useState(false),
    [near, setNear] = useState<Place>(),
    [radius, setRadius] = useState("10"),
    [debounced, search] = useState(term);
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("sevak-current-position") || "null",
      );
      const ageMs = Date.now() - Number(saved?.capturedAt);
      if (
        Number(saved?.accuracyM) > 0 &&
        Number.isFinite(ageMs) &&
        ageMs >= 0 &&
        ageMs <= 5 * 60 * 1000 &&
        Array.isArray(saved.point) &&
        saved.point.length === 2 &&
        saved.point.every(Number.isFinite)
      )
        setNear(saved);
      else localStorage.removeItem("sevak-current-position");
    } catch {
      localStorage.removeItem("sevak-current-position");
    }
  }, []);
  useEffect(() => {
    const x = setTimeout(() => search(term), 250);
    return () => clearTimeout(x);
  }, [term]);
  const filters = new URLSearchParams({
    q: debounced,
    category,
    hub,
    open: String(open),
  });
  if (near) {
    filters.set("lon", String(near.point[0]));
    filters.set("lat", String(near.point[1]));
    filters.set("km", radius);
  }
  const q = useData("bazaar/shops?" + filters);
  return (
    <>
      <div className="section-heading">
        <h1>{t("Local Bazaar", "स्थानीय बाज़ार")}</h1>
        <Link href="/register-shop">{t("Register shop", "दुकान जोड़ें")}</Link>
      </div>
      <SearchBox
        value={term}
        onChange={set}
        label={t(
          "Search shops, categories or supplies",
          "दुकान, श्रेणी या सामान खोजें",
        )}
      />
      <div className="tabs">
        <button aria-pressed={!category} onClick={() => choose("")}>
          {t("All", "सभी")}
        </button>
        {[...categories, ...catalog].map(([id, en, hi]) => (
          <button
            key={id}
            aria-pressed={category === id}
            onClick={() => choose(id)}
          >
            {t(en, hi)}
          </button>
        ))}
      </div>
      <details className="filters">
        <summary>
          {t(
            "Verified shops · Location and hours",
            "सत्यापित दुकानें · स्थान और समय",
          )}
        </summary>
        <div className="panel">
          <Field
            required={false}
            label={t("Market hub", "बाज़ार केंद्र")}
            value={hub}
            onChange={(e) => setHub(e.target.value)}
          />
          <div className="form-grid">
            <PlacePicker
              label={t("Near a village or town", "गाँव या शहर के पास")}
              value={near}
              onChange={setNear}
            />
            <label>
              {t("Within", "दायरा")}
              <select
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
              >
                {[2, 5, 10, 25, 50, 100].map((km) => (
                  <option value={km} key={km}>
                    {km} {t("km", "किमी")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={open}
              onChange={(e) => setOpen(e.target.checked)}
            />{" "}
            {t("Open now", "अभी खुला है")}
          </label>
        </div>
      </details>
      <Results
        query={q}
        empty={t("No shops match this search.", "इस खोज में कोई दुकान नहीं मिली।")}
      >
        {(rows) => (
          <div className="cards">
            {rows.map((s) => (
              <Link key={s.id} className="card" href={"/shop/" + s.id}>
                {s.images?.[0] ? (
                  <ShopCardPhoto id={s.images[0]} name={s.name} />
                ) : (
                  <span className="category-symbol">
                    <Store />
                  </span>
                )}
                <h3>{s.name}</h3>
                <p>{s.description}</p>
                <small>
                  {s.hub} · {s.hours}
                  {s.distanceKm != null &&
                    " · " + s.distanceKm.toFixed(1) + t(" km", " किमी")}
                </small>
              </Link>
            ))}
          </div>
        )}
      </Results>
    </>
  );
}
export function Shop({ id }: { id: string }) {
  const t = useText(),
    q = useData("bazaar/shops/" + id, !!id),
    reviews = useData("trust-safety/reviews?shopId=" + id, !!id),
    [items, setItems] = useState([{ description: "", quantity: 1, unit: "" }]),
    [destination, setDestination] = useState<Place>(),
    [address, setAddress] = useState(""),
    [notes, setNotes] = useState(""),
    [photos, setPhotos] = useState<string[]>([]),
    task = useTask(),
    router = useRouter();
  if (!q.data)
    return (
      <Results query={q} empty={t("Shop unavailable", "दुकान उपलब्ध नहीं है")}>
        {() => null}
      </Results>
    );
  const s = q.data;
  const cat = [...categories, ...catalog].find((c) => c[0] === s.category);
  return (
    <>
      <div className="status">
        <ShieldCheck size={15} style={{ display: "inline" }} />{" "}
        {t("Verified shop", "सत्यापित दुकान")}
      </div>
      <h1>{s.name}</h1>
      <p>
        {cat ? t(cat[1], cat[2]) : s.category} · {s.hub}
      </p>
      <div className="panel">
        <p>{s.description}</p>
        <p className="row">
          <MapPin size={18} />
          {s.address} · {s.landmark}
        </p>
        <p className="row">
          <Clock size={18} />
          {s.hours}
        </p>
        <div className="buttons">
          {s.phone && (
            <a href={"tel:" + s.phone} className="btn outline">
              <Phone size={17} />
              {t("Call shop", "फ़ोन करें")}
            </a>
          )}
          {s.whatsapp && (
            <a
              href={"https://wa.me/" + s.whatsapp.replace(/\D/g, "")}
              className="btn outline"
            >
              <MessageCircle size={17} />
              WhatsApp
            </a>
          )}
        </div>
        {s.images?.map((id: string) => (
          <ShopPhoto key={id} id={id} />
        ))}
      </div>
      <ShopProducts
        shopId={id}
        onAdd={(product: any) =>
          setItems((current) => {
            const next = [...current];
            const empty = next.findIndex((item) => !item.description.trim());
            const line = {
              description: product.name,
              quantity: 1,
              unit: product.unit || "",
            };
            if (empty >= 0) next[empty] = line;
            else next.push(line);
            return next;
          })
        }
      />
      <h2>{t("Place an order", "ऑर्डर दें")}</h2>
      <Gate>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            if (!destination) return;
            void task.run(async () => {
              await api("order/orders", "POST", {
                shopId: id,
                items,
                destination: {
                  ...destination,
                  name: [destination.name, address.trim()]
                    .filter(Boolean)
                    .join(" · "),
                },
                notes,
                photoIds: photos,
              });
              router.push("/activity");
            });
          }}
        >
          {items.map((item, i) => (
            <fieldset key={i}>
              <legend>
                {t("Item", "सामान")} {i + 1}
              </legend>
              <Field
                label={t("What do you need?", "क्या चाहिए?")}
                value={item.description}
                onChange={(e) =>
                  setItems(
                    items.map((x, j) =>
                      j === i ? { ...x, description: e.target.value } : x,
                    ),
                  )
                }
              />
              <div className="form-grid">
                <Field
                  type="number"
                  min="1"
                  max="999"
                  label={t("Quantity", "मात्रा")}
                  value={item.quantity}
                  onChange={(e) =>
                    setItems(
                      items.map((x, j) =>
                        j === i
                          ? { ...x, quantity: Number(e.target.value) }
                          : x,
                      ),
                    )
                  }
                />
                <Field
                  label={t("Unit (piece, kg…)", "इकाई (नग, किलो…)")}
                  value={item.unit}
                  onChange={(e) =>
                    setItems(
                      items.map((x, j) =>
                        j === i ? { ...x, unit: e.target.value } : x,
                      ),
                    )
                  }
                />
              </div>
            </fieldset>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              setItems([...items, { description: "", quantity: 1, unit: "" }])
            }
          >
            {t("Add another item", "और सामान जोड़ें")}
          </Button>
          <PlacePicker
            label={t("Delivery village and landmark", "डिलीवरी गाँव और पता")}
            value={destination}
            onChange={setDestination}
          />
          <Field
            required={false}
            maxLength={120}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            label={t("House number or landmark", "मकान नंबर या पहचान की जगह")}
          />
          <Field
            required={false}
            label={t("Notes", "अन्य जानकारी")}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <p>
            {t(
              "Add product photos or a handwritten list",
              "सामान या हाथ से लिखी सूची की फ़ोटो जोड़ें",
            )}{" "}
            · {photos.length}/4
          </p>
          {photos.length < 4 && (
            <Upload
              purpose="item"
              onDone={(id) => setPhotos([...photos, id])}
            />
          )}
          <Button disabled={!destination || task.busy}>
            {t("Send order request", "ऑर्डर अनुरोध भेजें")}
          </Button>
          <Feedback message={task.message} />
        </form>
      </Gate>
      <h2>{t("Shop reviews", "दुकान की समीक्षाएँ")}</h2>
      <Results
        query={reviews}
        empty={t("No reviews yet.", "अभी कोई समीक्षा नहीं है।")}
      >
        {(rows) =>
          rows.map((r, i) => (
            <p key={i} className="row">
              <Star size={16} />
              {r.stars}/5 {r.comment}
            </p>
          ))
        }
      </Results>
    </>
  );
}
function ShopCardPhoto({ id, name }: { id: string; name: string }) {
  const q = useData("trust-safety/uploads/" + id);
  return q.data ? (
    <img
      className="shop-card-photo"
      src={q.data.url}
      alt={name + " shop"}
      loading="lazy"
    />
  ) : null;
}
function ShopProducts({
  shopId,
  onAdd,
}: {
  shopId: string;
  onAdd: (product: any) => void;
}) {
  const t = useText(),
    q = useData("bazaar/shops/" + shopId + "/products", !!shopId);
  if (!q.data?.length) return null;
  return (
    <section
      className="shop-products"
      aria-label={t("Shop products", "Shop products")}
    >
      <h2>{t("Products available", "Products available")}</h2>
      <div className="product-grid">
        {q.data.map((product: any) => (
          <ProductCard key={product.id} product={product} onAdd={onAdd} />
        ))}
      </div>
    </section>
  );
}
function ProductCard({
  product,
  onAdd,
}: {
  product: any;
  onAdd: (product: any) => void;
}) {
  const t = useText(),
    q = useData("trust-safety/uploads/" + product.imageId),
    [enlarged, setEnlarged] = useState(false);
  return (
    <article className="product-card">
      {q.data && (
        <button
          type="button"
          className="product-photo-open"
          aria-label={t(
            "Enlarge photo of " + product.name,
            "Enlarge photo of " + product.name,
          )}
          onClick={() => setEnlarged(true)}
        >
          <img src={q.data.url} alt={product.name} loading="lazy" />
          <span>{t("View larger photo", "View larger photo")}</span>
        </button>
      )}
      <div className="product-copy">
        <h3>{product.name}</h3>
        {product.description && <p>{product.description}</p>}
        {product.pricePaise != null && (
          <p className="product-price">
            {rupees(product.pricePaise)}
            {product.unit ? " / " + product.unit : ""}
          </p>
        )}
        <button
          type="button"
          className="btn outline"
          onClick={() => onAdd(product)}
        >
          {t("Add to order", "Add to order")}
        </button>
      </div>
      {enlarged && q.data && (
        <dialog
          open
          className="product-lightbox"
          aria-modal="true"
          aria-labelledby={"product-photo-title-" + product.id}
          onClick={(event) => {
            if (event.target === event.currentTarget) setEnlarged(false);
          }}
        >
          <div className="product-lightbox-content">
            <div className="section-heading">
              <h2 id={"product-photo-title-" + product.id}>{product.name}</h2>
              <button
                type="button"
                className="btn outline"
                onClick={() => setEnlarged(false)}
              >
                {t("Close photo", "Close photo")}
              </button>
            </div>
            <img src={q.data.url} alt={product.name} />
          </div>
        </dialog>
      )}
    </article>
  );
}
export function ShopPhoto({ id }: { id: string }) {
  const q = useData("trust-safety/uploads/" + id);
  return q.data ? (
    <img
      className="shop-photo"
      src={q.data.url}
      alt="Shop photo"
      loading="lazy"
    />
  ) : null;
}
export function Upload({
  purpose,
  onDone,
}: {
  purpose: string;
  onDone: (id: string) => void;
}) {
  const t = useText(),
    task = useTask();
  return (
    <>
      <label>
        {t("Attach a photo (up to 5 MB)", "तस्वीर लगाएँ (5 MB तक)")}
        <input
          type="file"
          accept="image/jpeg,image/webp,image/png"
          disabled={task.busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            void task.run(
              async () => {
                const grant = await api("trust-safety/uploads", "POST", {
                  purpose,
                  mime: file.type,
                  size: file.size,
                });
                if (grant.localDemo) {
                  const image = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onerror = () => reject(reader.error);
                    reader.onload = () =>
                      resolve(String(reader.result).split(",")[1]);
                    reader.readAsDataURL(file);
                  });
                  await api(
                    "trust-safety/uploads/" + grant.id + "/finish",
                    "POST",
                    { image },
                  );
                  onDone(grant.id);
                  return;
                }
                const form = new FormData();
                Object.entries(grant.fields).forEach(([k, v]) =>
                  form.append(k, String(v)),
                );
                form.append("file", file);
                const r = await fetch(grant.url, {
                  method: "POST",
                  body: form,
                });
                if (!r.ok) throw Error();
                await api(
                  "trust-safety/uploads/" + grant.id + "/finish",
                  "POST",
                  {},
                );
                onDone(grant.id);
              },
              t("Photo attached.", "तस्वीर जुड़ गई।"),
            );
          }}
        />
      </label>
      <Feedback message={task.message} />
    </>
  );
}
const shopFields = z.object({
  name: z.string().min(1),
  description: z.string().min(5),
  address: z.string().min(1),
  landmark: z.string().min(1),
  phone: z.string().min(10),
  whatsapp: z.string(),
  hours: z.string().min(1),
  hub: z.string().min(1),
  category: z.string().min(1),
  publishContact: z.boolean(),
});
export function RegisterShop() {
  const t = useText(),
    u = useSession(),
    mine = useData("bazaar/mine", !!u),
    profile = useData("identity/profile", !!u);
  const [editing, edit] = useState<any>(null);
  const [saved, show] = useState("");
  const [productShop, setProductShop] = useState<any>(null);
  return (
    <>
      <h1>
        {editing
          ? t("Edit shop", "दुकान में बदलाव करें")
          : t("Register your shop", "अपनी दुकान जोड़ें")}
      </h1>
      <Gate>
        {mine.data?.length > 0 && (
          <section className="panel">
            <h2>{t("My shops", "मेरी दुकानें")}</h2>
            {mine.data.map((shop: any) => (
              <div className="row" key={shop.id}>
                <div>
                  <strong>{shop.name}</strong>
                  <p>{stateLabel(shop.status, t)}</p>
                </div>
                <Button variant="outline" onClick={() => setProductShop(shop)}>
                  {t("Manage products", "Manage products")}
                </Button>
                {shop.status !== "SUSPENDED" && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      edit(shop);
                      show("");
                    }}
                  >
                    {t("Edit", "बदलें")}
                  </Button>
                )}
              </div>
            ))}
          </section>
        )}
        {productShop && (
          <ProductsManager
            shop={productShop}
            onClose={() => setProductShop(null)}
          />
        )}
        <Feedback message={saved} />
        {editing && (
          <Button variant="outline" onClick={() => edit(null)}>
            {t("Cancel editing", "बदलाव रद्द करें")}
          </Button>
        )}
        <ShopForm
          key={editing?.id || saved || "new"}
          shop={editing}
          owner={profile.data?.name}
          done={(message) => {
            edit(null);
            show(message);
            window.scrollTo(0, 0);
          }}
        />
      </Gate>
    </>
  );
}
function ProductsManager({
  shop,
  onClose,
}: {
  shop: any;
  onClose: () => void;
}) {
  const t = useText(),
    q = useData("bazaar/mine/" + shop.id + "/products"),
    task = useTask(),
    [editing, setEditing] = useState<any>(null);
  return (
    <section className="panel product-manager">
      <div className="section-heading">
        <h2>{t("Products for " + shop.name, "Products for " + shop.name)}</h2>
        <Button type="button" variant="outline" onClick={onClose}>
          {t("Close", "Close")}
        </Button>
      </div>
      <p>
        {t(
          "Add up to 12 featured products. Each one needs a clear photo.",
          "Add up to 12 featured products. Each one needs a clear photo.",
        )}
      </p>
      {(q.data?.filter((product: any) => product.active).length || 0) < 12 &&
        !editing && (
          <ProductForm
            key="new"
            shopId={shop.id}
            onSaved={() => {
              void q.refetch();
            }}
          />
        )}
      {editing && (
        <ProductForm
          key={editing.id}
          shopId={shop.id}
          product={editing}
          onSaved={() => {
            setEditing(null);
            void q.refetch();
          }}
        />
      )}
      {q.data?.map((product: any) => (
        <div className="product-manage-row" key={product.id}>
          <ShopPhoto id={product.imageId} />
          <div>
            <strong>{product.name}</strong>
            <small>
              {product.active
                ? t("Visible to shoppers", "Visible to shoppers")
                : t("Hidden from shoppers", "Hidden from shoppers")}
            </small>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setEditing(product)}
          >
            {t("Edit", "Edit")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={task.busy}
            onClick={() =>
              void task.run(() =>
                api("bazaar/products/" + product.id, "PATCH", {
                  active: !product.active,
                }).then(() => q.refetch()),
              )
            }
          >
            {product.active ? t("Hide", "Hide") : t("Show", "Show")}
          </Button>
        </div>
      ))}
      <Feedback message={task.message} />
    </section>
  );
}
function ProductForm({
  shopId,
  product,
  onSaved,
}: {
  shopId: string;
  product?: any;
  onSaved: () => void;
}) {
  const t = useText(),
    task = useTask();
  const [name, setName] = useState(product?.name || ""),
    [description, setDescription] = useState(product?.description || ""),
    [price, setPrice] = useState(
      product?.pricePaise == null ? "" : String(product.pricePaise / 100),
    ),
    [unit, setUnit] = useState(product?.unit || ""),
    [imageId, setImageId] = useState(product?.imageId || "");
  return (
    <form
      className="product-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!imageId || !name.trim()) return;
        void task.run(
          async () => {
            const body = {
              name: name.trim(),
              description: description.trim(),
              pricePaise: price.trim() ? Math.round(Number(price) * 100) : null,
              unit: unit.trim(),
              imageId,
            };
            await api(
              product
                ? "bazaar/products/" + product.id
                : "bazaar/shops/" + shopId + "/products",
              product ? "PATCH" : "POST",
              body,
            );
            onSaved();
          },
          t("Product saved.", "Product saved."),
        );
      }}
    >
      <h3>
        {product
          ? t("Edit product", "Edit product")
          : t("Add a product", "Add a product")}
      </h3>
      <Field
        label={t("Product name", "Product name")}
        value={name}
        maxLength={120}
        onChange={(event) => setName(event.target.value)}
      />
      <Field
        required={false}
        label={t("Short description", "Short description")}
        value={description}
        maxLength={500}
        onChange={(event) => setDescription(event.target.value)}
      />
      <div className="form-grid">
        <Field
          required={false}
          type="number"
          min="0"
          step="0.01"
          label={t("Price (\u20b9)", "Price (\u20b9)")}
          value={price}
          onChange={(event) => setPrice(event.target.value)}
        />
        <Field
          required={false}
          label={t("Unit (piece, kg)", "Unit (piece, kg)")}
          value={unit}
          maxLength={40}
          onChange={(event) => setUnit(event.target.value)}
        />
      </div>
      <div className="product-upload">
        <strong>
          {t("Product photo (required)", "Product photo (required)")}
        </strong>
        {imageId && <ShopPhoto id={imageId} />}
        <Upload purpose="shop" onDone={setImageId} />
      </div>
      <div className="buttons">
        <Button disabled={task.busy || !imageId || !name.trim()}>
          {product
            ? t("Save product", "Save product")
            : t("Add product", "Add product")}
        </Button>
        {product && (
          <Button type="button" variant="outline" onClick={onSaved}>
            {t("Cancel", "Cancel")}
          </Button>
        )}
      </div>
      <Feedback message={task.message} />
    </form>
  );
}
function ShopForm({
  shop,
  owner,
  done,
}: {
  shop: any;
  owner?: string;
  done: (s: string) => void;
}) {
  const t = useText(),
    form = useForm({
      resolver: zodResolver(shopFields),
      defaultValues: {
        name: shop?.name || "",
        description: shop?.description || "",
        address: shop?.address || "",
        landmark: shop?.landmark || "",
        phone: shop?.phone || "",
        whatsapp: shop?.whatsapp || "",
        hours: shop?.hours || "09:00–18:00",
        hub: shop?.hub || "Najibabad",
        category: shop?.category || "agricultural",
        publishContact: Boolean(shop?.publishContact),
      },
    }),
    [loc, setLoc] = useState<Place | undefined>(
      shop ? { point: shop.point, name: shop.address } : undefined,
    ),
    [secondary, changeSecondary] = useState<string[]>(shop?.secondary || []),
    [images, add] = useState<string[]>(shop?.images || []),
    task = useTask();
  return (
    <>
      <form
        className="panel"
        onSubmit={form.handleSubmit((v, e) => {
          const draft =
            (e?.nativeEvent as SubmitEvent).submitter?.getAttribute("value") ===
            "draft";
          return task.run(async () => {
            await api(
              shop ? "bazaar/shops/" + shop.id : "bazaar/shops",
              shop ? "PATCH" : "POST",
              {
                ...v,
                whatsapp: v.whatsapp.trim() || undefined,
                point: loc?.point,
                images,
                draft,
                secondary: secondary.filter((c) => c !== v.category),
              },
            );
            form.reset();
            setLoc(undefined);
            add([]);
            changeSecondary([]);
            done(
              draft
                ? t("Draft saved.", "मसौदा सहेजा गया।")
                : t("Submitted for verification.", "सत्यापन के लिए भेजा गया।"),
            );
          });
        })}
      >
        {owner && (
          <p>
            {t("Owner", "दुकानदार")} · {owner}
          </p>
        )}
        {shop?.status === "VERIFIED" && (
          <p>
            {t(
              "Saving changes hides this listing until it is verified again.",
              "बदलाव सहेजने के बाद दुकान दोबारा सत्यापन तक छिपी रहेगी।",
            )}
          </p>
        )}
        <Field
          label={t("Shop name", "दुकान का नाम")}
          {...form.register("name")}
        />
        <label>
          {t("Category", "श्रेणी")}
          <select {...form.register("category")}>
            {[...categories, ...catalog].map(([id, en, hi]) => (
              <option key={id} value={id}>
                {t(en, hi)}
              </option>
            ))}
          </select>
        </label>
        <details className="filters">
          <summary>
            {t("Other categories (up to 3)", "अन्य श्रेणियाँ (अधिकतम 3)")}
          </summary>
          {[...categories, ...catalog].map(([id, en, hi]) => (
            <label key={id}>
              <input
                type="checkbox"
                checked={secondary.includes(id)}
                disabled={secondary.length === 3 && !secondary.includes(id)}
                onChange={(e) =>
                  changeSecondary(
                    e.target.checked
                      ? [...secondary, id]
                      : secondary.filter((v) => v !== id),
                  )
                }
              />{" "}
              {t(en, hi)}
            </label>
          ))}
        </details>
        <Field
          label={t("Products and services", "सामान और सेवाएँ")}
          minLength={5}
          {...form.register("description")}
        />
        <Field label={t("Market hub", "बाज़ार केंद्र")} {...form.register("hub")} />
        <PlacePicker
          label={t("Shop location", "दुकान का स्थान")}
          value={loc}
          onChange={setLoc}
        />
        {loc && process.env.NEXT_PUBLIC_GEOAPIFY_MAP_KEY && (
          <LocationPin value={loc} onChange={setLoc} />
        )}
        <Field
          label={t("Full address", "पूरा पता")}
          {...form.register("address")}
        />
        <Field
          label={t("Landmark", "पहचान की जगह")}
          {...form.register("landmark")}
        />
        <Field
          label={t("Phone", "मोबाइल नंबर")}
          type="tel"
          pattern="(?:[+]91)?[6-9][0-9]{9}"
          {...form.register("phone")}
        />
        <Field
          required={false}
          label={t("WhatsApp number (optional)", "WhatsApp नंबर (वैकल्पिक)")}
          type="tel"
          pattern="(?:[+]91)?[6-9][0-9]{9}"
          {...form.register("whatsapp")}
        />
        <Field
          label={t("Opening hours", "खुलने का समय")}
          pattern="(?:[01][0-9]|2[0-3]):[0-5][0-9](?:-|–)(?:[01][0-9]|2[0-3]):[0-5][0-9]"
          placeholder="09:00–18:00"
          {...form.register("hours")}
        />
        <label>
          <input type="checkbox" {...form.register("publishContact")} />{" "}
          {t("Show my contact number publicly", "मेरा संपर्क नंबर सार्वजनिक करें")}
        </label>
        {images.map((id) => (
          <div key={id} className="row">
            <ShopPhoto id={id} />
            <Button
              type="button"
              variant="outline"
              onClick={() => add(images.filter((x) => x !== id))}
            >
              {t("Remove photo", "तस्वीर हटाएँ")}
            </Button>
          </div>
        ))}
        {images.length < 6 && (
          <Upload purpose="shop" onDone={(id) => add([...images, id])} />
        )}
        <Button variant="outline" value="draft" disabled={!loc || task.busy}>
          {t("Save draft", "मसौदा सहेजें")}
        </Button>
        <Button disabled={!loc || task.busy}>
          {t("Submit for verification", "सत्यापन के लिए भेजें")}
        </Button>
        <Feedback message={task.message} />
      </form>
    </>
  );
}
export function Profile({ changeLanguage }: { changeLanguage: () => void }) {
  const t = useText(),
    lang = useLocale(),
    u = useSession(),
    profile = useData("identity/profile", !!u),
    task = useTask();
  const [mode, setMode] = useState<"otp" | "password" | "reset">("otp"),
    [phone, setPhone] = useState(""),
    [code, setCode] = useState(""),
    [password, setPassword] = useState(""),
    [name, setName] = useState(""),
    [village, setVillage] = useState(""),
    [pending, setPending] = useState<ConfirmationResult>(),
    [resetOk, setReset] = useState(false);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  useEffect(() => () => verifier.current?.clear(), []);
  useEffect(() => {
    if (profile.data) {
      setName(profile.data.name);
      setVillage(profile.data.village);
    }
  }, [profile.data]);
  const number = phone.startsWith("+91") ? phone : "+91" + phone;
  async function send() {
    verifier.current?.clear();
    verifier.current = new RecaptchaVerifier(auth(), "recaptcha", {
      size: "invisible",
    });
    setPending(await signInWithPhoneNumber(auth(), number, verifier.current));
  }
  const login = !u || (mode === "reset" && !resetOk);
  return (
    <>
      <h1>{t("Your profile", "आपकी प्रोफ़ाइल")}</h1>
      <button className="btn outline" onClick={changeLanguage}>
        {t("हिन्दी में देखें", "View in English")}
      </button>
      {!configured ? (
        <div className="panel">
          {t(
            "Phone sign-in is unavailable until Firebase is configured.",
            "Firebase कॉन्फ़िगरेशन के बाद मोबाइल से लॉग इन उपलब्ध होगा।",
          )}
        </div>
      ) : login ? (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            void task.run(
              async () => {
                if (mode === "password") {
                  const r = await api("identity/login", "POST", {
                    phone: number,
                    password,
                  });
                  await signInWithCustomToken(auth(), r.token);
                  setPassword("");
                } else if (!pending) {
                  await send();
                } else {
                  await pending.confirm(code);
                  setPending(undefined);
                  setCode("");
                  if (mode === "reset") setReset(true);
                }
              },
              mode !== "password" && !pending
                ? t(
                    "Enter the verification code sent to your phone.",
                    "मोबाइल पर आया सत्यापन कोड दर्ज करें।",
                  )
                : "",
            );
          }}
        >
          <h2>{t("Sign in", "लॉग इन करें")}</h2>
          <div className="tabs">
            {(["otp", "password", "reset"] as const).map((m, i) => (
              <button
                type="button"
                key={m}
                aria-pressed={mode === m}
                onClick={() => {
                  setPending(undefined);
                  setCode("");
                  setPassword("");
                  setMode(m);
                }}
              >
                {
                  [
                    t("Phone OTP", "मोबाइल OTP"),
                    t("Password", "पासवर्ड"),
                    t("Reset password", "पासवर्ड बदलें"),
                  ][i]
                }
              </button>
            ))}
          </div>
          <Field
            type="tel"
            label={t("Indian mobile number", "भारतीय मोबाइल नंबर")}
            autoComplete="tel"
            disabled={!!pending}
            pattern="(?:[+]91)?[6-9][0-9]{9}"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          {mode === "password" ? (
            <Field
              type="password"
              label={t("Password", "पासवर्ड")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          ) : pending ? (
            <Field
              label={t("Six-digit OTP", "छह अंकों का OTP")}
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          ) : (
            <p>
              {t(
                "Firebase uses your phone number for verification and abuse prevention.",
                "Firebase सत्यापन और दुरुपयोग रोकने के लिए आपका नंबर इस्तेमाल करता है।",
              )}
            </p>
          )}
          <div id="recaptcha" />
          <Button disabled={task.busy}>
            {mode === "password"
              ? t("Sign in", "लॉग इन करें")
              : pending
                ? t("Verify OTP", "OTP सत्यापित करें")
                : t("Send OTP", "OTP भेजें")}
          </Button>
        </form>
      ) : !resetOk &&
        !profile.data &&
        !(profile.error instanceof ApiError && profile.error.status === 404) ? (
        <Results query={profile} empty={t("Loading…", "लोड हो रहा है…")}>
          {() => null}
        </Results>
      ) : (
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            void task.run(async () => {
              if (resetOk) {
                await api("identity/reset", "POST", { password });
                await signOut(auth());
                setReset(false);
                setMode("otp");
              } else if (profile.data) {
                await api("identity/profile", "PATCH", {
                  name,
                  village,
                  language: lang,
                });
              } else {
                await api("identity/register", "POST", {
                  name,
                  village,
                  language: lang,
                  password,
                });
              }
              setPassword("");
            });
          }}
        >
          <h2>
            {resetOk
              ? t("Set a new password", "नया पासवर्ड बनाएँ")
              : profile.data
                ? t("Account details", "खाते की जानकारी")
                : t("Finish registration", "पंजीकरण पूरा करें")}
          </h2>
          {!resetOk && (
            <>
              {profile.data && (
                <Field
                  readOnly
                  onFocus={(e) => e.target.select()}
                  label={t(
                    "Account ID for receiving parcels",
                    "पार्सल लेने के लिए खाता आईडी",
                  )}
                  value={profile.data.uid}
                />
              )}
              <Field
                label={t("Your name", "अपना नाम")}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Field
                label={t("Preferred village", "अपना गाँव")}
                value={village}
                onChange={(e) => setVillage(e.target.value)}
              />
            </>
          )}
          {(resetOk || !profile.data) && (
            <Field
              type="password"
              minLength={10}
              label={t(
                "Password (10 characters minimum)",
                "पासवर्ड (कम से कम 10 अक्षर)",
              )}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
          <Button disabled={task.busy}>{t("Save", "सहेजें")}</Button>
        </form>
      )}
      <Feedback message={task.message} />
      {u && (
        <div className="buttons">
          <Link className="btn outline" href="/register-shop">
            {t("Register shop", "दुकान जोड़ें")}
          </Link>
          <Link className="btn outline" href="/vehicle">
            {t("Register vehicle", "वाहन जोड़ें")}
          </Link>
          <Link className="btn outline" href="/report">
            {t("Report a problem", "समस्या बताएँ")}
          </Link>
          {profile.data?.admin && (
            <Link className="btn outline" href="/admin">
              {t("Administration", "प्रशासन")}
            </Link>
          )}
          <Button
            variant="outline"
            onClick={() =>
              task.run(async () => {
                if (!(await isSupported())) throw Error();
                const reg = await navigator.serviceWorker.ready;
                const token = await getToken(getMessaging(), {
                  vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
                  serviceWorkerRegistration: reg,
                });
                await api("notification/devices", "POST", {
                  token,
                  language: lang,
                  enabled: true,
                });
              })
            }
          >
            {t("Enable push alerts", "पुश सूचनाएँ चालू करें")}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setMode("reset");
              setReset(false);
              setPending(undefined);
            }}
          >
            {t("Change password", "पासवर्ड बदलें")}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setName("");
              setVillage("");
              setPassword("");
              setMode("otp");
              setReset(false);
              setCode("");
              setPending(undefined);
              void signOut(auth());
            }}
          >
            {t("Sign out", "लॉग आउट")}
          </Button>
        </div>
      )}
    </>
  );
}
