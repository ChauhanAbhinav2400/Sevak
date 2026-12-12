"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  House,
  Store,
  BusFront,
  ClipboardList,
  UserRound,
  Bell,
  MapPin,
  ArrowUpRight,
  ArrowRight,
  Package,
  Route,
  ChevronDown,
  Languages,
  ArrowLeft,
  Search,
  Tractor,
  Carrot,
  Plug,
  Shirt,
  Hammer,
} from "lucide-react";
import {
  Session,
  useIdentity,
  useText,
  useData,
  useSession,
} from "../lib/client";
import { stateLabel } from "../lib/labels";
import { when, api, useTask, type Place } from "../lib/client";
import { Results, PlacePicker, Feedback } from "./fields";
import { Bazaar, Shop, RegisterShop, Profile } from "./bazaar";
import { Rides, Publish, Vehicle, Delivery, Market } from "./transport";
import { Activity, Inbox, Admin, Report } from "./activity";
import { useRouter } from "next/navigation";
const nav = [
  ["home", "Home", "होम", House],
  ["bazaar", "Bazaar", "बाज़ार", Store],
  ["rides", "Rides", "सवारी", BusFront],
  ["activity", "Activity", "गतिविधि", ClipboardList],
  ["profile", "Profile", "प्रोफ़ाइल", UserRound],
] as const;
export const categories = [
  ["agricultural", "Farm supplies", "कृषि सामग्री", Tractor],
  ["grocery", "Groceries", "किराना", Carrot],
  ["electrical", "Electrical", "बिजली का सामान", Plug],
  ["clothing", "Clothing", "कपड़े", Shirt],
  ["hardware", "Hardware", "हार्डवेयर", Hammer],
] as const;
const actions = [
  [
    "bazaar",
    "Find shops",
    "दुकान खोजें",
    "Local Bazaar",
    "स्थानीय बाज़ार",
    Store,
    "sage",
  ],
  [
    "rides",
    "Find a ride",
    "सवारी खोजें",
    "Passenger bookings",
    "यात्री बुकिंग",
    BusFront,
    "sand",
  ],
  [
    "delivery",
    "Get delivery",
    "सामान मंगवाएँ",
    "Orders and parcels",
    "ऑर्डर और पार्सल",
    Package,
    "clay",
  ],
  [
    "publish",
    "Post a ride",
    "सवारी जोड़ें",
    "Share your trip",
    "अपनी यात्रा साझा करें",
    Route,
    "blue",
  ],
] as const;
function Brand() {
  return (
    <Link href="/" className="brand" aria-label="SEVAK (सेवक)">
      <img src="/mark.svg" width="40" height="40" alt="" />
      <strong>SEVAK</strong>
      <span>सेवक</span>
    </Link>
  );
}
function Home({ village }: { village: string }) {
  const t = useText(),
    trips = useData("ride/trips"),
    u = useSession(),
    orders = useData("order/orders", !!u),
    bookings = useData("ride/bookings", !!u);
  const current = [
    ...(orders.data || [])
      .filter(
        (o: any) => !["REJECTED", "CANCELLED", "FULFILLED"].includes(o.state),
      )
      .slice(0, 2)
      .map((o: any) => ({
        id: o.id,
        label: o.items[0]?.description,
        tab: "orders",
        state: o.state,
      })),
    ...(bookings.data || [])
      .filter((b: any) => ["CONFIRMED", "PENDING", "BOARDED"].includes(b.state))
      .slice(0, 2)
      .map((b: any) => ({
        id: b.id,
        label:
          t("Ride booking", "सवारी बुकिंग") +
          " · " +
          b.seats +
          " " +
          t("seats", "सीटें"),
        tab: "bookings",
        state: b.state,
      })),
  ];
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="place-tag">
            <MapPin size={15} />
            {village || t("Local market", "स्थानीय बाज़ार")}
          </div>
          <h1>
            {t(
              "Bringing the city closer to your village.",
              "शहर का सामान, गाँव तक आसान।",
            )}
          </h1>
          <form action="/bazaar" className="hero-search">
            <Search size={19} />
            <input
              aria-label={t("Search shops", "दुकान खोजें")}
              name="q"
              placeholder={t("Search shops or supplies", "दुकान या सामान खोजें")}
            />
            <button type="submit" aria-label={t("Search", "खोजें")}>
              <ArrowRight size={18} />
            </button>
          </form>
        </div>
        <div className="hero-art" role="presentation" />
      </section>
      <section>
        <h2>{t("What do you need?", "आपको क्या चाहिए?")}</h2>
        <div className="action-grid">
          {actions.map(([path, en, hi, sub, subhi, Icon, color]) => (
            <Link key={path} className={"action " + color} href={"/" + path}>
              <span className="action-icon">
                <Icon size={24} />
              </span>
              <span>
                <strong>{t(en, hi)}</strong>
                <small>{t(sub, subhi)}</small>
              </span>
              <ArrowUpRight className="action-arrow" size={17} />
            </Link>
          ))}
        </div>
      </section>
      <section className="bazaar-strip">
        <div className="section-heading">
          <h2>{t("Browse the bazaar", "बाज़ार में खोजें")}</h2>
          <Link href="/bazaar">
            {t("All shops", "सभी दुकानें")} <ArrowRight size={16} />
          </Link>
        </div>
        <div className="category-grid">
          {categories.map(([id, en, hi, I]) => (
            <Link href={"/bazaar?category=" + id} key={id}>
              <I size={24} />
              <span>{t(en, hi)}</span>
            </Link>
          ))}
        </div>
      </section>
      {u && current.length > 0 && (
        <section className="panel">
          <div className="section-heading">
            <h2>{t("In progress", "अभी जारी है")}</h2>
            <Link href="/activity">{t("View all", "सभी देखें")}</Link>
          </div>
          {current.map(
            (i: { id: string; tab: string; label: string; state: string }) => (
              <Link className="row" key={i.id} href={"/activity?tab=" + i.tab}>
                <span>{i.label}</span>
                <span className="status">{stateLabel(i.state, t)}</span>
              </Link>
            ),
          )}
        </section>
      )}
      <section>
        <div className="section-heading">
          <h2>{t("Upcoming rides", "आगामी सवारियाँ")}</h2>
          <Link href="/rides">
            {t("Find a ride", "सवारी खोजें")} <ArrowRight size={16} />
          </Link>
        </div>
        <Results
          query={trips}
          empty={t(
            "No upcoming rides have been published.",
            "अभी कोई आगामी सवारी प्रकाशित नहीं है।",
          )}
        >
          {(rows) =>
            rows.slice(0, 3).map((r) => (
              <Link className="row" key={r.id} href="/rides">
                <BusFront size={20} />
                <span>
                  {r.stops[0].name} → {r.stops.at(-1).name}
                </span>
                <small>{when(r.depart, t("en", "hi"))}</small>
              </Link>
            ))
          }
        </Results>
      </section>
      <div className="link-row">
        <Link href="/register-shop">
          <Store />
          {t("Register your shop", "अपनी दुकान जोड़ें")}
        </Link>
        {u && (
          <Link href="/activity">
            <ClipboardList />
            {t("My orders and bookings", "मेरे ऑर्डर और बुकिंग")}
          </Link>
        )}
      </div>
    </>
  );
}
function Shell({
  route,
  id,
  lang,
  change,
}: {
  route: string;
  id?: string;
  lang: string;
  change: () => void;
}) {
  const u = useIdentity();
  return (
    <Session.Provider value={u}>
      <Content route={route} id={id} lang={lang} change={change} />
    </Session.Provider>
  );
}
function Content({
  route,
  id,
  lang,
  change,
}: {
  route: string;
  id?: string;
  lang: string;
  change: () => void;
}) {
  const t = useText(),
    router = useRouter(),
    u = useSession();
  const profile = useData("identity/profile", Boolean(u));
  const alerts = useData("notification/inbox", !!u);
  const unread = alerts.data?.unread ?? 0;
  const [selecting, toggle] = useState(false),
    [chosen, choose] = useState<Place>(),
    [cached, cache] = useState("");
  const task = useTask();
  useEffect(() => {
    cache(localStorage.getItem("sevak-locality") || "");
  }, []);
  const village = profile.data?.village || cached;
  const views: Record<string, React.ReactNode> = {
    home: <Home village={village} />,
    bazaar: <Bazaar />,
    shop: <Shop id={id || ""} />,
    profile: <Profile changeLanguage={change} />,
    rides: <Rides />,
    publish: <Publish />,
    vehicle: <Vehicle />,
    delivery: <Delivery />,
    activity: <Activity />,
    inbox: <Inbox />,
    admin: <Admin />,
    market: <Market />,
    report: <Report />,
    "register-shop": <RegisterShop />,
  };
  const active =
    route === "shop" || route === "register-shop"
      ? "bazaar"
      : route === "vehicle" || route === "publish"
        ? "rides"
        : route;
  const links = nav.map(([path, en, hi, I]) => (
    <Link
      key={path}
      aria-current={path === active ? "page" : undefined}
      href={path === "home" ? "/" : "/" + path}
    >
      <I size={20} />
      <span>{t(en, hi)}</span>
    </Link>
  ));
  return (
    <>
      <header>
        <div className="bar">
          <Brand />
          <nav className="desktop-nav">{links.slice(0, 4)}</nav>
          <div className="tools">
            <button className="language" onClick={change}>
              <Languages size={17} />
              {lang === "en" ? "हिन्दी" : "English"}
            </button>
            <Link
              className="circle"
              href="/inbox"
              aria-label={t("Notifications", "सूचनाएँ")}
            >
              <Bell size={20} />
              {unread > 0 && (
                <span className="badge">{unread > 9 ? "9+" : unread}</span>
              )}
            </Link>
            <Link
              className="circle profile-shortcut"
              href="/profile"
              aria-label={t("Profile", "प्रोफ़ाइल")}
            >
              <UserRound size={20} />
            </Link>
          </div>
        </div>
      </header>
      <main>
        {route === "home" ? (
          <>
            <div className="context-line">
              <button
                className="pick-place"
                aria-expanded={selecting}
                onClick={() => toggle(!selecting)}
              >
                <MapPin size={17} />
                {village || t("Set your location", "अपना स्थान चुनें")}
                <ChevronDown size={15} />
              </button>
              <span>
                {village
                  ? t("Market hub · ", "बाज़ार केंद्र · ") + village
                  : t(
                      "Set a location to see nearby options",
                      "आस-पास के विकल्प देखने के लिए स्थान चुनें",
                    )}
              </span>
            </div>
            {selecting && (
              <section className="panel">
                <PlacePicker
                  label={t("Your village or locality", "आपका गाँव या इलाका")}
                  value={chosen}
                  onChange={choose}
                />
                <button
                  className="btn primary"
                  disabled={!chosen || task.busy}
                  onClick={() => {
                    if (chosen)
                      void task.run(async () => {
                        if (chosen.accuracyM)
                          localStorage.setItem(
                            "sevak-current-position",
                            JSON.stringify({
                              ...chosen,
                              capturedAt: Date.now(),
                            }),
                          );
                        else localStorage.removeItem("sevak-current-position");
                        if (profile.data)
                          await api("identity/profile", "PATCH", {
                            village: chosen.name,
                          });
                        else {
                          localStorage.setItem("sevak-locality", chosen.name);
                          cache(chosen.name);
                        }
                        toggle(false);
                      }, "");
                  }}
                >
                  {t("Use this location", "यह स्थान चुनें")}
                </button>
                <Feedback message={task.message} />
              </section>
            )}
          </>
        ) : (
          <button
            className="back"
            onClick={() =>
              history.length > 1 ? router.back() : router.push("/")
            }
          >
            <ArrowLeft size={17} />
            {t("Back", "वापस")}
          </button>
        )}
        {process.env.NEXT_PUBLIC_DEMO_MODE === "true" && (
          <p className="demo">
            {t(
              "Demo environment · Fictional shops, people and trips",
              "डेमो परिवेश · काल्पनिक दुकानें, लोग और यात्राएँ",
            )}
          </p>
        )}
        {views[route]}
      </main>
      <nav className="bottom-nav">{links}</nav>
    </>
  );
}
export function Application({ route, id }: { route: string; id?: string }) {
  const [client] = useState(() => new QueryClient()),
    [lang, setLang] = useState("hi");
  useEffect(() => {
    const locale =
      localStorage.getItem("sevak-language") === "en" ? "en" : "hi";
    document.documentElement.lang = locale;
    setLang(locale);
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  function change() {
    const v = lang === "hi" ? "en" : "hi";
    localStorage.setItem("sevak-language", v);
    document.cookie =
      "sevak-language=" + v + ";path=/;max-age=31536000;SameSite=Lax";
    document.documentElement.lang = v;
    setLang(v);
  }
  return (
    <NextIntlClientProvider locale={lang} messages={{}} timeZone="Asia/Kolkata">
      <QueryClientProvider client={client}>
        <Shell route={route} id={id} lang={lang} change={change} />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}
