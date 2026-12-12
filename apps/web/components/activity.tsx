"use client";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  api,
  useData,
  useTask,
  useText,
  useSession,
  rupees,
  when,
  type Place,
} from "../lib/client";
import { Feedback, Field, Gate, Results, PlacePicker } from "./fields";
import { ShopPhoto } from "./bazaar";
import { ParcelForm } from "./transport";
import { stateLabel } from "../lib/labels";
import { Button } from "./ui/button";
function ParticipantContact({ path }: { path: string }) {
  const t = useText(),
    [show, setShow] = useState(false),
    q = useData(path + "/contact", show);
  if (!show)
    return (
      <Button variant="outline" onClick={() => setShow(true)}>
        {t("Show contact", "संपर्क देखें")}
      </Button>
    );
  return q.data ? (
    <a className="btn outline" href={"tel:" + q.data.phone}>
      {t("Call", "फ़ोन करें")} · {q.data.name}
    </a>
  ) : (
    <Results query={q} empty={t("Contact unavailable", "संपर्क उपलब्ध नहीं है")}>
      {() => null}
    </Results>
  );
}
function Status({ v }: { v: string }) {
  return <span className="status">{stateLabel(v, useText())}</span>;
}
function Purchase({ o }: { o: any }) {
  const u = useSession(),
    t = useText(),
    task = useTask(),
    seller = u?.uid === o.seller;
  const [prepaid, setPrepaid] = useState(Boolean(o.prepaid));
  const parcels = useData("delivery/parcels", o.state === "READY_FOR_PICKUP");
  const parcel = parcels.data?.find((p: any) => p.orderId === o.id);
  const quote = o.quotes[0];
  function action(a: string) {
    return task.run(() =>
      api("order/orders/" + o.id + "/action", "POST", {
        action: a,
        revision: o.revision,
      }),
    );
  }
  const buttons: [boolean, string, string, string][] = [
    [
      !seller && o.state === "QUOTED",
      "accept",
      "Accept this quotation",
      "यह भाव स्वीकार करें",
    ],
    [
      seller && ["REQUESTED", "QUOTED"].includes(o.state),
      "reject",
      "Reject request",
      "अनुरोध अस्वीकार करें",
    ],
    [
      seller && !o.acknowledged && ["CONFIRMED", "PREPARING"].includes(o.state),
      "acknowledge",
      "Acknowledge direct payment",
      "सीधा भुगतान प्राप्त होने की पुष्टि",
    ],
    [
      seller && o.state === "CONFIRMED",
      "prepare",
      "Start preparing",
      "तैयारी शुरू करें",
    ],
    [
      seller && o.state === "PREPARING" && (!o.prepaid || o.acknowledged),
      "ready",
      "Ready for pickup",
      "पिकअप के लिए तैयार",
    ],
    [
      [
        "REQUESTED",
        "QUOTED",
        "CONFIRMED",
        "PREPARING",
        "READY_FOR_PICKUP",
      ].includes(o.state),
      "cancel",
      "Request cancellation",
      "रद्द करने का अनुरोध",
    ],
    [
      seller && o.state === "CANCEL_REQUESTED",
      "approve-cancel",
      "Approve cancellation",
      "रद्द करना स्वीकार करें",
    ],
  ];
  return (
    <article className="panel">
      <Status v={o.state} />
      <h3>{o.items.map((i: any) => i.description).join(", ")}</h3>
      <p>{o.destination.name}</p>
      {o.notes && <p>{o.notes}</p>}
      {o.photoIds?.map((id: string) => (
        <ShopPhoto key={id} id={id} />
      ))}
      <ul className="numeric-list">
        {o.items.map((i: any) => (
          <li key={i.id}>
            {i.quantity} {i.unit} · {i.description}
          </li>
        ))}
      </ul>
      {quote && (
        <div>
          <strong>
            {t("Quotation", "भाव")} #{quote.revision} · {rupees(quote.total)}
          </strong>
          {quote.lines.map((l: any, i: number) => (
            <p key={i}>
              {l.description} · {l.quantity} × {rupees(l.unitPrice)}
            </p>
          ))}
          <small>
            {o.prepaid
              ? t("Direct prepayment requested", "सीधे अग्रिम भुगतान का अनुरोध")
              : t("Pay the shop directly", "दुकानदार को सीधे भुगतान करें")}
          </small>
        </div>
      )}
      {seller && ["REQUESTED", "QUOTED"].includes(o.state) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            void task.run(() =>
              api("order/orders/" + o.id + "/quote", "POST", {
                prepaid,
                lines: o.items.map((i: any) => ({
                  description: String(fields.get("description-" + i.id)),
                  quantity: Number(fields.get("quantity-" + i.id)),
                  unitPrice: Math.round(
                    Number(fields.get("price-" + i.id)) * 100,
                  ),
                })),
              }),
            );
          }}
        >
          {o.items.map((i: any, index: number) => {
            const previous = quote?.lines[index];
            return (
              <fieldset key={i.id}>
                <legend>{i.description}</legend>
                <Field
                  name={"description-" + i.id}
                  label={t("Item or alternative", "सामान या विकल्प")}
                  defaultValue={previous?.description || i.description}
                  maxLength={300}
                />
                <div className="form-grid">
                  <Field
                    name={"quantity-" + i.id}
                    type="number"
                    label={
                      t("Available quantity", "उपलब्ध मात्रा") + " · " + i.unit
                    }
                    min={1}
                    max={999}
                    defaultValue={previous?.quantity ?? i.quantity}
                  />
                  <Field
                    name={"price-" + i.id}
                    type="number"
                    label={t("Unit price (₹)", "प्रति इकाई मूल्य (₹)")}
                    min={0}
                    step=".01"
                    defaultValue={previous ? previous.unitPrice / 100 : ""}
                  />
                </div>
              </fieldset>
            );
          })}
          <label>
            <input
              type="checkbox"
              checked={prepaid}
              onChange={(e) => setPrepaid(e.target.checked)}
            />{" "}
            {t("Require direct prepayment", "अग्रिम भुगतान चाहिए")}
          </label>
          <Button disabled={task.busy}>{t("Send quotation", "भाव भेजें")}</Button>
        </form>
      )}
      <div className="buttons">
        {buttons
          .filter((b) => b[0])
          .map(([, a, en, hi]) => (
            <Button
              variant="outline"
              key={a}
              disabled={task.busy}
              onClick={() => action(a)}
            >
              {t(en, hi)}
            </Button>
          ))}
      </div>
      {!seller && o.state === "FULFILLED" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void task.run(() =>
              api("trust-safety/reviews", "POST", {
                orderId: o.id,
                stars: Number(f.get("stars")),
                comment: f.get("comment"),
              }),
            );
          }}
        >
          <Field
            label={t("Rating (1–5)", "रेटिंग (1–5)")}
            name="stars"
            type="number"
            min={1}
            max={5}
          />
          <Field name="comment" label={t("Review", "समीक्षा")} />
          <Button disabled={task.busy}>
            {t("Submit review", "समीक्षा भेजें")}
          </Button>
        </form>
      )}
      {o.state === "READY_FOR_PICKUP" &&
        (parcel ? (
          <Parcel key={parcel.id + parcel.state} p={parcel} />
        ) : (
          <Link href="/activity?tab=parcels">
            {t("Check delivery status", "डिलीवरी की स्थिति देखें")}
          </Link>
        ))}
      <Feedback message={task.message} />
    </article>
  );
}
function Parcel({ p }: { p: any }) {
  const t = useText(),
    u = useSession(),
    task = useTask(),
    isSender = u?.uid === p.sender,
    isDriver = p.driver === u?.uid,
    path = "delivery/parcels/" + p.id;
  const matches = useData(
      path + "/matches",
      isSender && p.state === "MATCHING",
    ),
    offers = useData(path + "/offers", isSender && p.state === "MATCHING");
  const [display, setDisplay] = useState(""),
    [entered, type] = useState("");
  const purpose = p.state === "ASSIGNED" ? "pickup" : "delivery",
    handoff = ["ASSIGNED", "PICKED_UP", "IN_TRANSIT"].includes(p.state);
  const holder = purpose === "pickup" ? isDriver : p.receiver === u?.uid,
    checker = purpose === "pickup" ? p.handover === u?.uid : isDriver;
  const actions: [boolean, string, string, string][] = [
    [
      isDriver && p.state === "ASSIGNMENT_PENDING",
      "accept",
      "Accept parcel and fee",
      "पार्सल और शुल्क स्वीकार करें",
    ],
    [
      isDriver && p.state === "PICKED_UP",
      "dispatch",
      "Start delivery",
      "डिलीवरी शुरू करें",
    ],
    [
      isSender &&
        !p.orderId &&
        ["REQUESTED", "MATCHING", "ASSIGNED", "ASSIGNMENT_PENDING"].includes(
          p.state,
        ),
      "cancel",
      "Cancel parcel",
      "पार्सल रद्द करें",
    ],
    [
      isDriver && ["ASSIGNMENT_PENDING", "ASSIGNED"].includes(p.state),
      "withdraw",
      "Withdraw from assignment",
      "डिलीवरी छोड़ें",
    ],
    [
      isDriver && ["PICKED_UP", "IN_TRANSIT"].includes(p.state),
      "failed",
      "Report delivery failure",
      "डिलीवरी असफल बताएँ",
    ],
    [
      isSender && p.state === "FAILED",
      "return",
      "Request return",
      "वापसी का अनुरोध",
    ],
    [
      isDriver && p.state === "RETURN_REQUESTED",
      "return-transit",
      "Start return",
      "वापसी शुरू करें",
    ],
    [
      isDriver && p.state === "RETURN_IN_TRANSIT",
      "returned",
      "Confirm return",
      "वापसी की पुष्टि",
    ],
  ];
  return (
    <article className="panel">
      <Status v={p.state} />
      <h3>
        {p.pickup.name} → {p.destination.name}
      </h3>
      <p>
        {p.description} · {rupees(p.fee)}
      </p>
      {handoff && <ParticipantContact path={path} />}
      {p.state === "REQUESTED" && isSender && <ParcelForm parcelId={p.id} />}
      {isSender && p.state === "MATCHING" && (
        <>
          <h3>{t("Compatible rides", "अनुकूल सवारियाँ")}</h3>
          <Results
            query={matches}
            empty={t(
              "Your request is available to eligible transporters.",
              "आपका अनुरोध योग्य परिवहनकर्ताओं को उपलब्ध है।",
            )}
          >
            {(rows) =>
              rows.map((m) => (
                <div key={m.trip.id} className="row">
                  <span>
                    {m.trip.driverName} · {m.trip.vehicleCategory}
                    <br />
                    {m.trip.stops[0].name} → {m.trip.stops.at(-1).name}
                    <br />
                    {when(m.eta, t("en", "hi"))} IST ·{" "}
                    {rupees(m.trip.parcelFee)}
                  </span>
                  <Button
                    disabled={task.busy}
                    onClick={() =>
                      task.run(async () => {
                        const o = await api(path + "/offers", "POST", {
                          tripId: m.trip.id,
                          fee: m.trip.parcelFee,
                        });
                        await api(path + "/select", "POST", { offerId: o.id });
                      })
                    }
                  >
                    {t("Choose", "चुनें")}
                  </Button>
                </div>
              ))
            }
          </Results>
          {offers.data
            ?.filter((o: any) =>
              matches.data?.some((m: any) => m.trip.id === o.tripId),
            )
            .map((o: any) => (
              <Button
                key={o.id}
                disabled={task.busy}
                onClick={() =>
                  task.run(() =>
                    api(path + "/select", "POST", { offerId: o.id }),
                  )
                }
              >
                {t("Accept offer", "प्रस्ताव स्वीकार करें")} ·{" "}
                {
                  matches.data?.find((m: any) => m.trip.id === o.tripId)?.trip
                    .driverName
                }{" "}
                · {rupees(o.fee)}
              </Button>
            ))}
        </>
      )}
      <div className="buttons">
        {actions
          .filter((a) => a[0])
          .map(([, a, en, hi]) => (
            <Button
              key={a}
              variant="outline"
              disabled={task.busy}
              onClick={() =>
                task.run(() => api(path + "/action", "POST", { action: a }))
              }
            >
              {t(en, hi)}
            </Button>
          ))}
      </div>
      {handoff && holder && (
        <div>
          <Button
            variant="outline"
            disabled={task.busy}
            onClick={() =>
              task.run(
                async () =>
                  setDisplay((await api(path + "/code/" + purpose)).code),
                "",
              )
            }
          >
            {purpose === "pickup"
              ? t("Show pickup code", "पिकअप कोड देखें")
              : t("Show delivery code", "डिलीवरी कोड देखें")}
          </Button>{" "}
          <Button
            variant="quiet"
            disabled={task.busy}
            onClick={() =>
              task.run(
                async () =>
                  setDisplay(
                    (await api(path + "/regenerate/" + purpose, "POST", {}))
                      .code,
                  ),
                "",
              )
            }
          >
            {t("Get a new code", "नया कोड लें")}
          </Button>
          {display && <p className="code">{display}</p>}
        </div>
      )}
      {handoff && checker && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void task.run(async () => {
              await api(path + "/verify/" + purpose, "POST", { code: entered });
              type("");
              setDisplay("");
            });
          }}
        >
          <Field
            label={
              purpose === "pickup"
                ? t("Pickup code from transporter", "परिवहनकर्ता का पिकअप कोड")
                : t("Delivery code from receiver", "प्राप्तकर्ता का डिलीवरी कोड")
            }
            pattern="[0-9]{6}"
            inputMode="numeric"
            value={entered}
            onChange={(e) => type(e.target.value)}
          />
          <Button disabled={task.busy}>
            {t("Verify handover", "हस्तांतरण सत्यापित करें")}
          </Button>
        </form>
      )}
      <Feedback message={task.message} />
    </article>
  );
}
function Booking({ b }: { b: any }) {
  const t = useText(),
    u = useSession(),
    trip = useData("ride/trips/" + b.tripId),
    task = useTask(),
    driver = trip.data?.driver === u?.uid;
  return (
    <article className="panel">
      <Status v={b.state} />
      {["CONFIRMED", "BOARDED"].includes(b.state) && (
        <ParticipantContact path={"ride/bookings/" + b.id} />
      )}
      <h3>{trip.data?.stops.map((s: Place) => s.name).join(" → ")}</h3>
      <p>
        {b.seats} {t("seats", "सीटें")}
      </p>
      <div className="buttons">
        {[
          [
            driver && b.state === "PENDING",
            "confirm",
            "Confirm booking",
            "बुकिंग स्वीकार करें",
          ],
          [
            driver && b.state === "CONFIRMED",
            "board",
            "Confirm boarding",
            "यात्री सवार",
          ],
          [
            driver && b.state === "BOARDED",
            "complete",
            "Complete trip",
            "यात्रा पूरी करें",
          ],
          [
            ["CONFIRMED", "PENDING"].includes(b.state),
            "cancel",
            "Cancel booking",
            "बुकिंग रद्द करें",
          ],
        ]
          .filter((x) => x[0])
          .map(([, a, en, hi]) => (
            <Button
              key={String(a)}
              variant="outline"
              onClick={() =>
                task.run(() =>
                  api("ride/bookings/" + b.id + "/action", "POST", {
                    action: a,
                  }),
                )
              }
            >
              {t(String(en), String(hi))}
            </Button>
          ))}
      </div>
      <Feedback message={task.message} />
    </article>
  );
}
export function Activity() {
  const t = useText(),
    u = useSession(),
    params = useSearchParams(),
    [tab, set] = useState(params.get("tab") || "orders");
  useEffect(() => {
    set(params.get("tab") || "orders");
  }, [params]);
  const paths: Record<string, string> = {
    orders: "order/orders",
    parcels: "delivery/parcels",
    bookings: "ride/bookings",
    trips: "ride/mine",
  };
  const q = useData(paths[tab] || paths.orders, !!u);
  return (
    <>
      <h1>{t("Activity", "गतिविधि")}</h1>
      <Gate>
        <div className="tabs">
          {[
            ["orders", "Orders", "ऑर्डर"],
            ["parcels", "Deliveries", "डिलीवरी"],
            ["bookings", "Bookings", "बुकिंग"],
            ["trips", "My rides", "मेरी सवारियाँ"],
          ].map(([k, en, hi]) => (
            <button key={k} aria-pressed={tab === k} onClick={() => set(k)}>
              {t(en, hi)}
            </button>
          ))}
        </div>
        <Results
          query={q}
          empty={t("No activity here yet.", "यहाँ अभी कोई गतिविधि नहीं है।")}
        >
          {(rows) =>
            rows.map((r) =>
              tab === "orders" ? (
                <Purchase key={r.id} o={r} />
              ) : tab === "parcels" ? (
                <Parcel key={r.id + r.state} p={r} />
              ) : tab === "trips" ? (
                <MyTrip key={r.id} r={r} />
              ) : r.kind === "PASSENGER" ? (
                <Booking key={r.id} b={r} />
              ) : null,
            )
          }
        </Results>
      </Gate>
    </>
  );
}
function MyTrip({ r }: { r: any }) {
  const t = useText(),
    lang = useLocale(),
    templates = useData("ride/templates"),
    saved = templates.data?.some((s: any) => s.id === r.id),
    task = useTask();
  return (
    <article className="panel">
      <h3>{r.stops.map((s: Place) => s.name).join(" → ")}</h3>
      <Status v={r.state} />
      <p>
        {when(r.depart, lang)} IST · {rupees(r.fare, lang)} · {r.seats}{" "}
        {t("seats", "सीटें")}
      </p>
      {r.state === "PUBLISHED" && (
        <details className="filters">
          <summary>
            {t("Edit departure and fares", "समय और किराया बदलें")}
          </summary>
          <p>
            {t(
              "Available until a booking is made.",
              "बुकिंग से पहले ही बदलाव कर सकते हैं।",
            )}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void task.run(() =>
                api("ride/trips/" + r.id + "/edit", "POST", {
                  depart: new Date(f.get("depart") + "+05:30").toISOString(),
                  fare: Math.round(Number(f.get("fare")) * 100),
                  parcelFee: Math.round(Number(f.get("fee")) * 100),
                }),
              );
            }}
          >
            <Field
              type="datetime-local"
              name="depart"
              label={t("Departure (IST)", "प्रस्थान (भारतीय समय)")}
              defaultValue={new Date(new Date(r.depart).getTime() + 19800000)
                .toISOString()
                .slice(0, 16)}
            />
            <Field
              name="fare"
              type="number"
              min="0"
              step="0.01"
              defaultValue={r.fare / 100}
              label={t("Passenger fare (₹)", "यात्री किराया (₹)")}
            />
            <Field
              name="fee"
              type="number"
              min="0"
              step="0.01"
              defaultValue={r.parcelFee / 100}
              label={t("Parcel fee (₹)", "पार्सल शुल्क (₹)")}
            />
            <Button disabled={task.busy}>{t("Save", "सहेजें")}</Button>
          </form>
        </details>
      )}
      <div className="buttons">
        <Button
          variant="outline"
          disabled={task.busy || !templates.data}
          onClick={() =>
            task.run(() =>
              api("ride/trips/" + r.id + "/template", "POST", {
                saved: !saved,
              }),
            )
          }
        >
          {saved
            ? t("Remove saved route", "सहेजा मार्ग हटाएँ")
            : t("Save route", "मार्ग सहेजें")}
        </Button>
        {(r.state === "PUBLISHED"
          ? [
              ["IN_PROGRESS", "Start ride", "यात्रा शुरू करें"],
              ["CANCELLED", "Cancel ride", "सवारी रद्द करें"],
            ]
          : r.state === "IN_PROGRESS"
            ? [["COMPLETED", "Complete ride", "यात्रा पूरी करें"]]
            : []
        ).map(([state, en, hi]) => (
          <Button
            variant="outline"
            key={state}
            onClick={() =>
              task.run(() =>
                api("ride/trips/" + r.id + "/action", "POST", {
                  state,
                  progress: state === "COMPLETED" ? 1 : r.progress,
                }),
              )
            }
          >
            {t(en, hi)}
          </Button>
        ))}
      </div>
      <Feedback message={task.message} />
    </article>
  );
}
function noticeSubject(kind: string, t: (a: string, b: string) => string) {
  const labels: Record<string, [string, string]> = {
    order: ["Order", "ऑर्डर"],
    booking: ["Booking", "बुकिंग"],
    ride: ["Ride", "सवारी"],
    parcel: ["Delivery", "डिलीवरी"],
    report: ["Report", "शिकायत"],
    shop: ["Shop", "दुकान"],
  };
  const k = labels[kind.split(".")[0]];
  return k ? t(...k) : t("Update", "अपडेट");
}
export function Inbox() {
  const t = useText(),
    lang = useLocale(),
    u = useSession(),
    q = useData("notification/inbox", !!u),
    task = useTask();
  return (
    <>
      <h1>{t("Notifications", "सूचनाएँ")}</h1>
      <Gate>
        <Results
          query={{ ...q, data: q.data?.items }}
          empty={t("No notifications yet.", "अभी कोई सूचना नहीं है।")}
        >
          {(rows) =>
            rows.map((n) => (
              <article key={n.id} className="row">
                <div>
                  <strong>
                    {noticeSubject(n.kind, t)} ·{" "}
                    {stateLabel(n.kind.split(".").at(-1).toUpperCase(), t)}
                  </strong>
                  <p>{when(n.createdAt, lang)}</p>
                </div>
                {!n.read && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      task.run(() =>
                        api("notification/inbox/" + n.id + "/read", "POST", {}),
                      )
                    }
                  >
                    {t("Mark as read", "पढ़ा हुआ चिह्नित करें")}
                  </Button>
                )}
                <Link
                  href={
                    n.kind.startsWith("parcel.")
                      ? "/activity?tab=parcels"
                      : /^(booking|ride)\./.test(n.kind)
                        ? "/activity?tab=bookings"
                        : n.kind.startsWith("shop.")
                          ? "/register-shop"
                          : "/activity"
                  }
                >
                  {t("View activity", "गतिविधि देखें")}
                </Link>
              </article>
            ))
          }
        </Results>
        <Feedback message={task.message} />
      </Gate>
    </>
  );
}
export function Report() {
  const t = useText(),
    task = useTask();
  return (
    <>
      <h1>{t("Report a problem", "समस्या बताएँ")}</h1>
      <Gate>
        <form
          className="panel"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            void task.run(() =>
              api("trust-safety/reports", "POST", Object.fromEntries(f)),
            );
          }}
        >
          <label>
            {t("Type", "प्रकार")}
            <select name="kind">
              <option value="COMPLAINT">{t("Complaint", "शिकायत")}</option>
              <option value="DISPUTE">{t("Dispute", "विवाद")}</option>
              <option value="PROHIBITED_GOODS">
                {t("Prohibited goods", "प्रतिबंधित सामान")}
              </option>
            </select>
          </label>
          <Field
            name="subject"
            label={t(
              "Order, ride or shop reference",
              "ऑर्डर, सवारी या दुकान का संदर्भ",
            )}
          />
          <Field
            name="details"
            minLength={8}
            label={t("Describe what happened", "समस्या का विवरण")}
          />
          <Button disabled={task.busy}>
            {t("Submit report", "रिपोर्ट जमा करें")}
          </Button>
          <Feedback message={task.message} />
        </form>
      </Gate>
    </>
  );
}
const adminLabels: Record<string, [string, string]> = {
  identity: ["Accounts", "खाते"],
  bazaar: ["Shops", "दुकानें"],
  order: ["Orders", "ऑर्डर"],
  geospatial: ["Locations", "स्थान"],
  ride: ["Ride network", "सवारियाँ"],
  delivery: ["Parcel delivery", "पार्सल डिलीवरी"],
  notification: ["Messages", "संदेश"],
  accounts: ["Registered accounts", "पंजीकृत खाते"],
  shops: ["Registered shops", "पंजीकृत दुकानें"],
  orders: ["Requests", "अनुरोध"],
  locations: ["Locations", "स्थान"],
  villages: ["Verified villages", "सत्यापित गाँव"],
  routes: ["Road routes", "सड़क मार्ग"],
  rides: ["All rides", "सभी सवारियाँ"],
  reservations: ["Passenger bookings", "यात्री बुकिंग"],
  activeDrivers: ["Active transporters", "सक्रिय परिवहनकर्ता"],
  published: ["Upcoming rides", "आगामी सवारियाँ"],
  vehicles: ["Vehicles", "वाहन"],
  deliveries: ["Requests", "अनुरोध"],
  completed: ["Delivered", "डिलीवरी पूरी"],
  assignments: ["Assignments", "आवंटन"],
  cancelPercent: ["Cancelled (%)", "रद्द (%)"],
  matchPercent: ["Matched (%)", "मिलान (%)"],
  averageFee: ["Average delivery fee", "औसत शुल्क"],
  matchMinutes: ["Minutes to match", "मिलान में मिनट"],
  notifications: ["Notifications", "सूचनाएँ"],
  COUNTRY: ["Country", "देश"],
  STATE: ["State", "राज्य"],
  DISTRICT: ["District", "ज़िला"],
  HUB: ["Market hub", "बाज़ार केंद्र"],
  VILLAGE: ["Village", "गाँव"],
  LANDMARK: ["Landmark", "पहचान की जगह"],
};
export function Admin() {
  const t = useText(),
    u = useSession(),
    me = useData("identity/profile", !!u),
    q = useData("trust-safety/admin", me.data?.admin === true),
    task = useTask(),
    [location, setLocation] = useState<Place>();
  return (
    <>
      <h1>{t("Administration", "प्रशासन")}</h1>
      <Gate>
        {me.data?.admin ? (
          <>
            <h2>{t("Platform activity", "प्लेटफ़ॉर्म गतिविधि")}</h2>
            {q.isError && (
              <Button onClick={() => q.refetch()}>
                {t("Retry", "फिर कोशिश करें")}
              </Button>
            )}
            <div className="cards">
              {Object.entries(q.data?.metrics || {}).map(([s, n]) => (
                <div className="card" key={s}>
                  <h3>{adminLabels[s] ? t(...adminLabels[s]) : s}</h3>
                  {Object.entries(n as object).map(([k, v]) => (
                    <p key={k}>
                      {adminLabels[k] ? t(...adminLabels[k]) : k} ·{" "}
                      {v == null
                        ? "—"
                        : k === "averageFee"
                          ? rupees(Number(v))
                          : String(v)}
                    </p>
                  ))}
                </div>
              ))}
            </div>
            {[
              ["shops", "shop"],
              ["vehicles", "vehicle"],
              ["reports", "report"],
            ].map(([key, kind]) => (
              <section key={key}>
                <h2>
                  {kind === "shop"
                    ? t("Shop approvals", "दुकान सत्यापन")
                    : kind === "vehicle"
                      ? t("Vehicle eligibility", "वाहन पात्रता")
                      : t("Complaints and disputes", "शिकायतें और विवाद")}
                </h2>
                {q.data?.[key]?.map((r: any) => (
                  <form
                    className="panel"
                    key={r.id}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void task.run(() =>
                        api("trust-safety/decisions", "POST", {
                          kind,
                          subject: r.id,
                          state: f.get("state"),
                          reason: f.get("reason"),
                        }),
                      );
                    }}
                  >
                    <h3>{r.name || r.registration || r.subject}</h3>
                    <p>{r.details || r.address || r.category}</p>
                    {r.documents?.map((id: string) => (
                      <PrivateDocument key={id} id={id} />
                    ))}
                    <label>
                      {t("Decision", "निर्णय")}
                      <select name="state">
                        {(kind === "report"
                          ? ["RESOLVED"]
                          : ["VERIFIED", "REJECTED", "SUSPENDED"]
                        ).map((s) => (
                          <option key={s} value={s}>
                            {stateLabel(s, t)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Field
                      name="reason"
                      label={t("Reason for audit record", "निर्णय का कारण")}
                    />
                    <Button disabled={task.busy}>
                      {t("Save decision", "निर्णय सहेजें")}
                    </Button>
                  </form>
                ))}
              </section>
            ))}
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void task.run(() =>
                  api("geospatial/places", "POST", {
                    name: f.get("name"),
                    hindi: f.get("hindi"),
                    kind: f.get("kind"),
                    parentId: f.get("parent") || null,
                    point: location?.point,
                    source: f.get("source"),
                    aliases: String(f.get("aliases"))
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                    verified: true,
                    radiusM: Number(f.get("radius")) || undefined,
                  }),
                );
              }}
            >
              <h2>{t("Verify a location", "स्थान सत्यापित करें")}</h2>
              <Field name="name" label={t("English name", "अंग्रेज़ी नाम")} />
              <Field name="hindi" label={t("Hindi name", "हिन्दी नाम")} />
              <label>
                {t("Location type", "स्थान प्रकार")}
                <select name="kind">
                  {[
                    "COUNTRY",
                    "STATE",
                    "DISTRICT",
                    "HUB",
                    "VILLAGE",
                    "LANDMARK",
                  ].map((k) => (
                    <option key={k} value={k}>
                      {t(...adminLabels[k])}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                name="parent"
                required={false}
                label={t("Parent location ID", "मूल स्थान की आईडी")}
              />
              <Field
                name="aliases"
                required={false}
                label={t("Alternative names", "दूसरे नाम")}
              />
              <Field
                name="source"
                label={t("Verification source", "सत्यापन स्रोत")}
              />
              <PlacePicker
                label={t("Verified point", "सत्यापित स्थान")}
                value={location}
                onChange={setLocation}
              />
              <Field
                name="radius"
                required={false}
                type="number"
                min={1}
                label={t("Service radius (m)", "सेवा दायरा (मीटर)")}
              />
              <Button disabled={task.busy}>
                {t("Save location", "स्थान सहेजें")}
              </Button>
            </form>
            <h2>{t("Audit history", "निर्णय इतिहास")}</h2>
            {q.data?.decisions?.map((d: any) => (
              <p className="row" key={d.id}>
                <Status v={d.state} />
                {d.reason}
              </p>
            ))}
            <Feedback message={task.message} />
          </>
        ) : (
          <p>
            {t("Administrator access required.", "प्रशासक की अनुमति आवश्यक है।")}
          </p>
        )}
      </Gate>
    </>
  );
}
function PrivateDocument({ id }: { id: string }) {
  const t = useText(),
    task = useTask(),
    [url, set] = useState("");
  return (
    <div>
      {url?.startsWith("data:image/webp;") ? (
        <img
          src={url}
          alt={t("Verification document", "सत्यापन दस्तावेज़")}
          width="480"
        />
      ) : url ? (
        <a href={url} target="_blank" rel="noreferrer">
          {t("Open document", "दस्तावेज़ खोलें")}
        </a>
      ) : (
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            task.run(
              async () => set((await api("trust-safety/uploads/" + id)).url),
              "",
            )
          }
        >
          {t("Review document", "दस्तावेज़ देखें")}
        </Button>
      )}
      <Feedback message={task.message} />
    </div>
  );
}
