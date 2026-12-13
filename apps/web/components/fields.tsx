"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, LocateFixed, Search } from "lucide-react";
import { type Place, api, useText, useSession } from "../lib/client";
import { useLocale } from "next-intl";
import { Button } from "./ui/button";
const MAX_PRECISE_LOCATION_ACCURACY_M = 1_000;
export function Gate({ children }: { children: React.ReactNode }) {
  const u = useSession(),
    t = useText();
  return u ? (
    <>{children}</>
  ) : (
    <section className="panel">
      <h2>{t("Sign in to continue", "जारी रखने के लिए लॉग इन करें")}</h2>
      <Link className="btn primary" href="/profile">
        {t("Sign in", "लॉग इन करें")}
      </Link>
    </section>
  );
}
export function Field({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label>
      {label}
      <input required {...props} />
    </label>
  );
}
export function Feedback({ message }: { message: string }) {
  return message ? (
    <p className="feedback" role="status">
      {message}
    </p>
  ) : null;
}
export function Results({
  query,
  empty,
  children,
}: {
  query: {
    isLoading: boolean;
    isError: boolean;
    refetch: () => unknown;
    data: any;
  };
  empty: string;
  children: (rows: any[]) => React.ReactNode;
}) {
  const t = useText();
  if (query.isLoading)
    return <p role="status">{t("Loading…", "लोड हो रहा है…")}</p>;
  if (query.isError)
    return (
      <div className="inline-state">
        <p>{t("Couldn’t load these results.", "जानकारी लोड नहीं हो सकी।")}</p>
        <Button variant="outline" onClick={() => query.refetch()}>
          {t("Try again", "फिर कोशिश करें")}
        </Button>
      </div>
    );
  return query.data?.length ? (
    <>{children(query.data)}</>
  ) : (
    <div className="inline-state">{empty}</div>
  );
}
export function PlacePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: Place;
  onChange: (p: Place | undefined) => void;
}) {
  const t = useText(),
    lang = useLocale(),
    [q, set] = useState(value?.name || ""),
    [items, list] = useState<Place[]>([]),
    [error, fail] = useState(""),
    [locating, setLocating] = useState(false),
    [gps, setGps] = useState<Place>();
  useEffect(() => {
    if (q.trim().length < 3 || q === value?.name) {
      list([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(
          "/api/geospatial/autocomplete?q=" +
            encodeURIComponent(q) +
            "&lang=" +
            lang,
          { signal: ctrl.signal },
        );
        if (!r.ok) throw Error();
        list(await r.json());
        fail("");
      } catch {
        if (!ctrl.signal.aborted) {
          list([]);
          fail(
            t(
              "Location search is unavailable.",
              "Location search is unavailable.",
            ),
          );
        }
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, lang, value?.name]);
  useEffect(() => {
    if (value?.name) {
      set(value.name);
      setGps(value.accuracyM ? value : undefined);
      fail("");
    }
  }, [value?.name, value?.accuracyM]);
  function pick(p: Place) {
    set(p.name);
    onChange(p);
    setGps(p.accuracyM ? p : undefined);
    list([]);
    fail("");
  }
  return (
    <div className="picker">
      <label>
        {label}
        <span className="input-icon">
          <MapPin size={18} />
          <input
            value={q}
            placeholder={t(
              "Search village, town or landmark",
              "Search village, town or landmark",
            )}
            onChange={(e) => {
              set(e.target.value);
              setGps(undefined);
              onChange(undefined);
            }}
          />
        </span>
      </label>
      {items.map((p, i) => (
        <button
          className="suggestion"
          type="button"
          key={i}
          onClick={() => pick(p)}
        >
          {p.name}
        </button>
      ))}
      <button
        className="text-action"
        type="button"
        disabled={locating}
        onClick={() => {
          if (!navigator.geolocation) {
            fail(
              t(
                "Location is unavailable on this device.",
                "Location is unavailable on this device.",
              ),
            );
            return;
          }
          setLocating(true);
          fail("");
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const point: [number, number] = [
                pos.coords.longitude,
                pos.coords.latitude,
              ];
              const accuracyM = pos.coords.accuracy;
              if (
                !Number.isFinite(accuracyM) ||
                accuracyM > MAX_PRECISE_LOCATION_ACCURACY_M
              ) {
                const reportedAccuracy = Number.isFinite(accuracyM)
                  ? accuracyM >= 1_000
                    ? `${Math.round(accuracyM / 1_000)} km`
                    : `${Math.round(accuracyM)} m`
                  : t("unknown", "unknown");
                setLocating(false);
                fail(
                  t(
                    `Your device only returned an approximate location (±${reportedAccuracy}). Search for your village or enable precise device location, then try again.`,
                    `आपके डिवाइस से केवल अनुमानित लोकेशन मिली (±${reportedAccuracy})। अपने गाँव या इलाके को खोजें, या सटीक लोकेशन चालू करके फिर कोशिश करें।`,
                  ),
                );
                return;
              }
              let name = t("Current GPS position", "Current GPS position");
              try {
                const rows = await api(
                  "geospatial/reverse?lon=" + point[0] + "&lat=" + point[1],
                );
                if (rows[0]?.name) name = rows[0].name;
              } catch {
                // Keep the fresh GPS point even when reverse geocoding is offline.
              }
              pick({ name, point, accuracyM });
              setLocating(false);
            },
            (err) => {
              setLocating(false);
              fail(
                err.code === err.PERMISSION_DENIED
                  ? t(
                      "Allow location access in your browser settings, then try again.",
                      "Allow location access in your browser settings, then try again.",
                    )
                  : err.code === err.TIMEOUT
                    ? t(
                        "Getting your GPS position timed out. Move to an open area and try again.",
                        "Getting your GPS position timed out. Move to an open area and try again.",
                      )
                    : t(
                        "Your device could not get a GPS position. Check location services and try again.",
                        "Your device could not get a GPS position. Check location services and try again.",
                      ),
              );
            },
            { enableHighAccuracy: true, maximumAge: 0, timeout: 25000 },
          );
        }}
      >
        <LocateFixed size={15} />
        {locating
          ? t("Getting precise GPS...", "Getting precise GPS...")
          : t("Use current location", "Use current location")}
      </button>
      {gps && (
        <small className="location-precision" role="status">
          {t("GPS accuracy", "GPS accuracy")} {"\u00b1"}
          {Math.round(gps.accuracyM!)} m
        </small>
      )}
      <Feedback message={error} />
    </div>
  );
}
export function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  return (
    <label className="search">
      <Search size={20} />
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
