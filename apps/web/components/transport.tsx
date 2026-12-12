"use client";
import { useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { BusFront } from "lucide-react";
import {
  api,
  rupees,
  when,
  useData,
  useSession,
  useTask,
  useText,
  type Place,
} from "../lib/client";
import { Feedback, Field, Gate, PlacePicker, Results } from "./fields";
import { Button } from "./ui/button";
import { Upload } from "./bazaar";
const RoadMap = dynamic(() => import("./road-map"), { ssr: false });
export function Rides() {
  const t = useText(),
    lang = useLocale(),
    u = useSession(),
    task = useTask();
  const [from, setFrom] = useState<Place>(),
    [to, setTo] = useState<Place>(),
    [seats, setSeats] = useState(1),
    [time, setTime] = useState(""),
    [search, set] = useState(""),
    [selected, pick] = useState<{
      pickup: Place;
      drop: Place;
      seats: number;
    }>();
  const q = useData(search || "ride/trips");
  return (
    <>
      <div className="section-heading">
        <h1>{t("Find a ride", "सवारी खोजें")}</h1>
        <Link href="/publish">{t("Post a ride", "सवारी जोड़ें")}</Link>
      </div>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          if (!from || !to) return;
          pick({ pickup: from, drop: to, seats });
          const q = new URLSearchParams({
            px: String(from.point[0]),
            py: String(from.point[1]),
            dx: String(to.point[0]),
            dy: String(to.point[1]),
            seats: String(seats),
          });
          if (time) q.set("after", new Date(time + "+05:30").toISOString());
          set("ride/search?" + q);
        }}
      >
        <div className="form-grid">
          <PlacePicker
            label={t("Pickup", "कहाँ से")}
            value={from}
            onChange={setFrom}
          />
          <PlacePicker
            label={t("Destination", "कहाँ तक")}
            value={to}
            onChange={setTo}
          />
          <Field
            label={t("Passengers", "यात्री")}
            type="number"
            min={1}
            max={12}
            value={seats}
            onChange={(e) => setSeats(+e.target.value)}
          />
          <Field
            type="datetime-local"
            required={false}
            label={t("Earliest pickup", "कब से")}
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
        <Button disabled={!from || !to}>
          {t("Search rides", "सवारी खोजें")}
        </Button>
      </form>
      <h2>
        {search
          ? t("Matching rides", "मिलती-जुलती सवारियाँ")
          : t("Upcoming rides", "आगामी सवारियाँ")}
      </h2>
      <Results
        query={q}
        empty={t(
          "No rides available for this journey.",
          "इस यात्रा के लिए कोई सवारी उपलब्ध नहीं है।",
        )}
      >
        {(rows) => (
          <div className="cards">
            {rows.map((m) => {
              const trip = m.trip || m;
              return (
                <article key={trip.id} className="card">
                  <BusFront />
                  <h3>
                    {trip.stops[0].name} → {trip.stops.at(-1).name}
                  </h3>
                  <p>
                    {trip.driverName} · {trip.completedRides}{" "}
                    {t("completed rides", "पूरी सवारियाँ")}
                  </p>
                  <p>
                    {t("Departure", "प्रस्थान")} · {when(trip.depart, lang)} IST
                  </p>
                  {m.eta && (
                    <p>
                      {t("Estimated pickup", "पिकअप का अनुमान")} ·{" "}
                      {when(m.eta, lang)} IST
                    </p>
                  )}
                  <p>
                    {trip.vehicleCategory} · {m.availableSeats ?? trip.seats}{" "}
                    {m.availableSeats != null
                      ? t("seats available", "सीटें खाली")
                      : t("seats", "सीटें")}{" "}
                    · {trip.parcels} {t("parcels", "पार्सल")}
                  </p>
                  {trip.stops.length > 2 && (
                    <small>
                      {t("Via", "रास्ते में")}{" "}
                      {trip.stops
                        .slice(1, -1)
                        .map((s: Place) => s.name)
                        .join(" · ")}
                    </small>
                  )}
                  <p>
                    {rupees(trip.fare, lang)} ·{" "}
                    {t("suggested fare", "सुझाया किराया")}
                  </p>
                  {selected &&
                    (u ? (
                      <Button
                        disabled={task.busy}
                        onClick={() =>
                          task.run(
                            () =>
                              api("ride/bookings", "POST", {
                                tripId: trip.id,
                                key: crypto.randomUUID(),
                                pickup: selected.pickup.point,
                                drop: selected.drop.point,
                                seats: selected.seats,
                              }),
                            t(
                              "Booking requested. Check Activity for confirmation.",
                              "अनुरोध भेजा गया। पुष्टि के लिए गतिविधि देखें।",
                            ),
                          )
                        }
                      >
                        {t("Request booking", "बुकिंग का अनुरोध")}
                      </Button>
                    ) : (
                      <Link href="/profile">
                        {t("Sign in to book", "बुकिंग के लिए लॉग इन करें")}
                      </Link>
                    ))}
                </article>
              );
            })}
          </div>
        )}
      </Results>
      <Feedback message={task.message} />
    </>
  );
}
const units = [
  ["seats", "Passenger seats", "यात्री सीटें", 1],
  ["weight", "Parcel load (kg)", "पार्सल भार (किग्रा)", 1000],
  ["volume", "Parcel space (litres)", "पार्सल जगह (लीटर)", 1000],
  ["parcels", "Parcel count", "पार्सल संख्या", 1],
] as const;
function CapacityFields({ defaults }: { defaults?: any }) {
  const t = useText();
  return (
    <div className="form-grid">
      {units.map(([key, en, hi, factor]) => (
        <Field
          key={key}
          type="number"
          min={0}
          step={factor === 1 ? 1 : 0.001}
          name={key}
          defaultValue={(defaults?.[key] || 0) / factor}
          label={t(en, hi)}
        />
      ))}
    </div>
  );
}
function limits(f: FormData) {
  return Object.fromEntries(
    units.map(([key, , , factor]) => [
      key,
      Math.round(Number(f.get(key)) * factor),
    ]),
  );
}
function Dimensions() {
  const t = useText();
  return (
    <fieldset>
      <legend>{t("Dimensions in centimetres", "माप सेंटीमीटर में")}</legend>
      <div className="form-grid">
        {[
          ["length", "Length", "लंबाई"],
          ["width", "Width", "चौड़ाई"],
          ["height", "Height", "ऊँचाई"],
        ].map(([key, en, hi]) => (
          <Field
            key={key}
            name={key}
            type="number"
            min="0.1"
            max="2000"
            step="0.1"
            label={t(en, hi)}
          />
        ))}
      </div>
    </fieldset>
  );
}
function dimensions(f: FormData) {
  return ["length", "width", "height"].map((k) => Number(f.get(k)));
}
export function Vehicle() {
  const t = useText(),
    task = useTask(),
    [docs, set] = useState<string[]>([]);
  return (
    <>
      <h1>{t("Register a vehicle", "वाहन जोड़ें")}</h1>
      <Gate>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void task.run(
              () =>
                api("ride/vehicles", "POST", {
                  category: f.get("category"),
                  registration: f.get("registration"),
                  documents: docs,
                  dimensions: dimensions(f),
                  ...limits(f),
                }),
              t(
                "Vehicle submitted for document review.",
                "वाहन सत्यापन के लिए भेजा गया।",
              ),
            );
          }}
        >
          <label>
            {t("Vehicle type", "वाहन प्रकार")}
            <select name="category">
              {[
                ["E-rickshaw", "ई-रिक्शा"],
                ["Auto-rickshaw", "ऑटो-रिक्शा"],
                ["Motorcycle", "मोटरसाइकिल"],
                ["Car", "कार"],
                ["Pickup", "पिकअप"],
                ["Mini truck", "मिनी ट्रक"],
                ["Other commercial vehicle", "अन्य वाणिज्यिक वाहन"],
              ].map(([en, hi]) => (
                <option key={en} value={en}>
                  {t(en, hi)}
                </option>
              ))}
            </select>
          </label>
          <Field
            name="registration"
            label={t("Registration number", "पंजीकरण नंबर")}
          />
          <CapacityFields />
          <Dimensions />
          <p>
            {t(
              "Attach your licence, insurance and applicable permits for review.",
              "सत्यापन के लिए लाइसेंस, बीमा और ज़रूरी परमिट जोड़ें।",
            )}{" "}
            · {docs.length}/8
          </p>
          <Upload
            purpose="verification"
            onDone={(id) => set((d) => [...d, id])}
          />
          <Button disabled={!docs.length || task.busy}>
            {t("Submit vehicle", "वाहन जमा करें")}
          </Button>
          <Feedback message={task.message} />
        </form>
      </Gate>
    </>
  );
}
export function Publish() {
  const t = useText(),
    u = useSession(),
    lang = useLocale(),
    vehicles = useData("ride/vehicles", !!u),
    history = useData("ride/mine", !!u),
    templates = useData("ride/templates", !!u),
    task = useTask(),
    router = useRouter();
  const [stops, setStops] = useState<(Place | undefined)[]>([
      undefined,
      undefined,
    ]),
    [step, setStep] = useState(1),
    [trip, setTrip] = useState<any>(),
    [road, setRoad] = useState<any>(),
    [vehicle, choose] = useState("");
  function repeat(row: any) {
    choose(row.vehicleId);
    setTrip({ ...row, depart: undefined, recurrence: null });
    setStops(row.stops);
    setStep(2);
  }
  return (
    <>
      <h1>{t("Post a ride", "सवारी जोड़ें")}</h1>
      <Gate>
        <div className="panel">
          <h2>
            {step}/3 ·{" "}
            {step === 1
              ? t("Route and stops", "रास्ता और पड़ाव")
              : step === 2
                ? t("Departure and capacity", "समय और क्षमता")
                : t("Review ride", "सवारी की पुष्टि")}
          </h2>
          {step === 1 ? (
            <>
              {(history.data?.length > 0 || templates.data?.length > 0) && (
                <div className="buttons">
                  {history.data?.[0] && (
                    <Button
                      variant="outline"
                      onClick={() => repeat(history.data[0])}
                    >
                      {t("Repeat last ride", "पिछली सवारी दोहराएँ")}
                    </Button>
                  )}
                  {templates.data?.map((r: any) => (
                    <Button
                      variant="outline"
                      key={r.id}
                      onClick={() => repeat(r)}
                    >
                      {t("Saved", "सहेजा गया")} ·{" "}
                      {r.stops.map((p: Place) => p.name).join(" → ")}
                    </Button>
                  ))}
                </div>
              )}
              {stops.map((p, i) => (
                <PlacePicker
                  key={i}
                  label={
                    i === 0
                      ? t("Origin", "शुरुआत")
                      : i === stops.length - 1
                        ? t("Destination", "मंज़िल")
                        : t("Intermediate stop", "बीच का पड़ाव")
                  }
                  value={p}
                  onChange={(v) =>
                    setStops(stops.map((old, j) => (j === i ? v : old)))
                  }
                />
              ))}
              <div className="buttons">
                <Button
                  variant="outline"
                  disabled={stops.length >= 12}
                  onClick={() =>
                    setStops((s) => [...s.slice(0, -1), undefined, s.at(-1)])
                  }
                >
                  {t("Add stop", "पड़ाव जोड़ें")}
                </Button>
                {stops.length > 2 && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      setStops((s) => [...s.slice(0, -2), s.at(-1)])
                    }
                  >
                    {t("Remove stop", "पड़ाव हटाएँ")}
                  </Button>
                )}
                <Button
                  disabled={!stops.every(Boolean)}
                  onClick={() => setStep(2)}
                >
                  {t("Continue", "आगे बढ़ें")}
                </Button>
              </div>
            </>
          ) : step === 2 ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void task.run(async () => {
                  const r = await api("geospatial/routes", "POST", {
                    stops,
                    corridor: Number(f.get("corridor")),
                  });
                  setRoad(r);
                  setTrip({
                    vehicleId: vehicle,
                    routeId: r.id,
                    depart: new Date(
                      String(f.get("depart")) + "+05:30",
                    ).toISOString(),
                    fare: Math.round(Number(f.get("fare")) * 100),
                    parcelFee: Math.round(Number(f.get("fee")) * 100),
                    maxDetour: Number(f.get("detour")),
                    recurrence: f.get("repeat") || null,
                    ...limits(f),
                  });
                  setStep(3);
                }, "");
              }}
            >
              <label>
                {t("Vehicle", "वाहन")}
                <select
                  required
                  value={vehicle}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">{t("Select vehicle", "वाहन चुनें")}</option>
                  {vehicles.data?.map((v: any) => (
                    <option key={v.id} value={v.id}>
                      {v.category} · {v.registration}
                    </option>
                  ))}
                </select>
              </label>
              <Link href="/vehicle">
                {t("Register another vehicle", "और वाहन जोड़ें")}
              </Link>
              <Field
                name="depart"
                type="datetime-local"
                defaultValue={
                  trip?.depart
                    ? new Date(new Date(trip.depart).getTime() + 19800000)
                        .toISOString()
                        .slice(0, 16)
                    : ""
                }
                label={t("Departure (IST)", "प्रस्थान (भारतीय समय)")}
              />
              <CapacityFields
                key={vehicle}
                defaults={
                  trip?.vehicleId === vehicle
                    ? trip
                    : vehicles.data?.find((v: any) => v.id === vehicle)
                }
              />
              <div className="form-grid">
                {[
                  ["fare", "Passenger fare (₹)", "यात्री किराया (₹)", 0],
                  ["fee", "Parcel fee (₹)", "पार्सल शुल्क (₹)", 0],
                  [
                    "detour",
                    "Maximum road detour (m)",
                    "अधिकतम अतिरिक्त दूरी (मीटर)",
                    2000,
                  ],
                  ["corridor", "Search corridor (m)", "खोज दायरा (मीटर)", 1000],
                ].map(([key, en, hi, v]) => (
                  <Field
                    key={key}
                    name={String(key)}
                    label={t(String(en), String(hi))}
                    type="number"
                    min="0"
                    step={key === "fare" || key === "fee" ? "0.01" : "1"}
                    defaultValue={
                      trip && key === "fare"
                        ? trip.fare / 100
                        : trip && key === "fee"
                          ? trip.parcelFee / 100
                          : trip && key === "detour"
                            ? trip.maxDetour
                            : v
                    }
                  />
                ))}
              </div>
              <label>
                {t("Repeat template", "आवर्ती यात्रा")}
                <select name="repeat" defaultValue={trip?.recurrence || ""}>
                  <option value="">{t("Once", "एक बार")}</option>
                  <option value="DAILY">
                    {t("Daily for 7 days", "7 दिन तक रोज़")}
                  </option>
                  <option value="WEEKLY">
                    {t("Weekly for 4 weeks", "4 हफ़्ते तक साप्ताहिक")}
                  </option>
                </select>
              </label>
              <Button disabled={task.busy}>
                {t("Review road route", "सड़क मार्ग देखें")}
              </Button>
            </form>
          ) : (
            <>
              <p>{stops.map((p) => p?.name).join(" → ")}</p>
              <p>
                {(road.meters / 1000).toFixed(1)} km ·{" "}
                {Math.round(road.seconds / 60)} min · {when(trip.depart, lang)}{" "}
                IST
              </p>
              <p>
                {trip.seats} {t("seats", "सीटें")} · {rupees(trip.fare, lang)} ·{" "}
                {trip.parcels} {t("parcels", "पार्सल")} ·{" "}
                {rupees(trip.parcelFee, lang)}
              </p>
              {trip.recurrence && (
                <strong>
                  {trip.recurrence === "DAILY"
                    ? t("7 daily departures", "रोज़ की 7 सवारियाँ")
                    : t("4 weekly departures", "साप्ताहिक 4 सवारियाँ")}
                </strong>
              )}
              <RoadMap geometry={road.geometry} />
              <Button
                disabled={task.busy}
                onClick={() =>
                  task.run(async () => {
                    await api("ride/trips", "POST", trip);
                    router.push("/rides");
                  })
                }
              >
                {t("Publish ride", "सवारी प्रकाशित करें")}
              </Button>
            </>
          )}
          {step > 1 && (
            <Button variant="quiet" onClick={() => setStep(step - 1)}>
              {t("Previous step", "पिछला चरण")}
            </Button>
          )}
          <Feedback message={task.message} />
        </div>
      </Gate>
    </>
  );
}
export function ParcelForm({ parcelId }: { parcelId?: string }) {
  const t = useText(),
    task = useTask(),
    router = useRouter(),
    [pickup, setPickup] = useState<Place>(),
    [drop, setDrop] = useState<Place>();
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void task.run(async () => {
          await api(
            parcelId
              ? "delivery/parcels/" + parcelId + "/details"
              : "delivery/parcels",
            "POST",
            {
              pickup,
              destination: drop,
              receiver: f.get("receiver") || undefined,
              description: [f.get("description"), f.get("handling")]
                .filter(Boolean)
                .join(" · "),
              category: f.get("category"),
              weight: Math.round(Number(f.get("weight")) * 1000),
              dimensions: dimensions(f),
              fee: Math.round(Number(f.get("fee")) * 100),
              ready: f.get("ready")
                ? new Date(String(f.get("ready")) + "+05:30").toISOString()
                : new Date().toISOString(),
              deadline: f.get("deadline")
                ? new Date(String(f.get("deadline")) + "+05:30").toISOString()
                : undefined,
              declared: f.get("declared") === "on",
            },
          );
          router.push("/activity?tab=parcels");
        });
      }}
    >
      {!parcelId && (
        <>
          <PlacePicker
            label={t("Pickup location", "पिकअप स्थान")}
            value={pickup}
            onChange={setPickup}
          />
          <PlacePicker
            label={t("Drop-off location", "डिलीवरी स्थान")}
            value={drop}
            onChange={setDrop}
          />
          <Field
            name="receiver"
            required={false}
            label={t(
              "Receiver account ID (leave blank for yourself)",
              "प्राप्तकर्ता की खाता आईडी (स्वयं के लिए खाली छोड़ें)",
            )}
          />
        </>
      )}
      <Field
        maxLength={176}
        name="description"
        label={t("Parcel contents", "पार्सल में क्या है")}
      />
      <Field
        maxLength={120}
        name="handling"
        required={false}
        label={t(
          "Handling instructions (optional)",
          "सामान सँभालने के निर्देश (वैकल्पिक)",
        )}
      />
      <label>
        {t("Category", "श्रेणी")}
        <select name="category">
          {[
            ["parts", "Spare parts", "पुर्ज़े"],
            ["clothing", "Clothing", "कपड़े"],
            ["documents", "Documents", "दस्तावेज़"],
            ["packaged-goods", "Packaged goods", "पैक किया सामान"],
          ].map(([id, en, hi]) => (
            <option key={id} value={id}>
              {t(en, hi)}
            </option>
          ))}
        </select>
      </label>
      <Field
        name="weight"
        type="number"
        min=".001"
        step=".001"
        label={t("Weight (kg)", "वजन (किग्रा)")}
      />
      <Dimensions />
      <Field
        name="fee"
        type="number"
        min={0}
        label={t("Suggested delivery fee (₹)", "सुझाया शुल्क (₹)")}
      />
      <Field
        name="ready"
        required={false}
        type="datetime-local"
        label={t(
          "Ready at (IST, leave blank for now)",
          "कब तैयार होगा (अभी के लिए खाली छोड़ें)",
        )}
      />
      <Field
        name="deadline"
        required={false}
        type="datetime-local"
        label={t("Deliver by", "कब तक पहुँचाना है")}
      />
      <label>
        <input name="declared" type="checkbox" required />{" "}
        {t(
          "I declare these contents and confirm they are permitted.",
          "मैं घोषित करता हूँ कि यह सामान अनुमत है।",
        )}
      </label>
      <Button disabled={task.busy || (!parcelId && (!pickup || !drop))}>
        {t("Find transporters", "परिवहनकर्ता खोजें")}
      </Button>
      <Feedback message={task.message} />
    </form>
  );
}
export function Delivery() {
  const t = useText();
  return (
    <>
      <div className="section-heading">
        <h1>{t("Get delivery", "सामान मंगवाएँ")}</h1>
        <Link href="/market">{t("Carry a parcel", "पार्सल पहुँचाएँ")}</Link>
      </div>
      <Gate>
        <ParcelForm />
      </Gate>
    </>
  );
}
export function Market() {
  const t = useText(),
    u = useSession(),
    q = useData("delivery/market", !!u),
    trips = useData("ride/mine", !!u),
    task = useTask(),
    [trip, choose] = useState("");
  return (
    <>
      <h1>{t("Parcel requests", "पार्सल अनुरोध")}</h1>
      <Gate>
        <label>
          {t("Your published ride", "आपकी प्रकाशित सवारी")}
          <select value={trip} onChange={(e) => choose(e.target.value)}>
            <option value="">{t("Select ride", "सवारी चुनें")}</option>
            {trips.data
              ?.filter(
                (r: any) =>
                  r.driver === u?.uid &&
                  r.parcels > 0 &&
                  r.state === "PUBLISHED" &&
                  new Date(r.depart) > new Date(),
              )
              .map((r: any) => (
                <option key={r.id} value={r.id}>
                  {r.stops.map((s: Place) => s.name).join(" → ")} ·{" "}
                  {when(r.depart, t("en", "hi"))}
                </option>
              ))}
          </select>
        </label>
        <Results
          query={q}
          empty={t("No parcels available.", "कोई पार्सल उपलब्ध नहीं है।")}
        >
          {(rows) =>
            rows.map((r) => (
              <article key={r.id} className="card">
                <p>
                  {r.weight / 1000} {t("kg", "किग्रा")} · {rupees(r.fee)}
                </p>
                <p>
                  {t("Ready", "तैयार")} · {when(r.ready, t("en", "hi"))}
                </p>
                <Button
                  disabled={!trip || task.busy}
                  onClick={() =>
                    task.run(() =>
                      api("delivery/parcels/" + r.id + "/offers", "POST", {
                        tripId: trip,
                        fee: r.fee,
                      }),
                    )
                  }
                >
                  {t("Offer delivery", "प्रस्ताव भेजें")}
                </Button>
              </article>
            ))
          }
        </Results>
        <Feedback message={task.message} />
      </Gate>
    </>
  );
}
