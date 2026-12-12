"use client";
import { useState, useEffect, createContext, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { type User, onAuthStateChanged } from "firebase/auth";
import { auth, configured } from "./firebase";
export const Session = createContext<User | null>(null);
export function useSession() {
  return useContext(Session);
}
export function useIdentity() {
  const [u, set] = useState<User | null>(null);
  const qc = useQueryClient();
  useEffect(() => {
    if (!configured) return;
    return onAuthStateChanged(auth(), (next) => {
      qc.clear();
      set(next);
    });
  }, [qc]);
  return u;
}
export function useText() {
  const lang = useLocale();
  return (en: string, hi: string) => (lang === "hi" ? hi : en);
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api(path: string, method = "GET", data?: unknown) {
  const token = configured ? await auth().currentUser?.getIdToken() : null;
  const r = await fetch("/api/" + path, {
    method,
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw new ApiError(r.status, result.message);
  return result;
}
export function useData(path: string, enabled = true) {
  const u = useSession();
  return useQuery({
    queryKey: [path, u?.uid],
    queryFn: () => api(path),
    enabled,
    retry: false,
    staleTime: 10000,
    refetchInterval:
      /^(order\/orders|delivery\/parcels|ride\/bookings|notification\/inbox)$/.test(
        path,
      )
        ? 20000
        : false,
  });
}
export function useTask() {
  const t = useText(),
    qc = useQueryClient(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function run(fn: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setMessage("");
    try {
      await fn();
      await qc.invalidateQueries();
      setMessage(success ?? t("Saved.", "सहेज लिया गया।"));
      return true;
    } catch (err) {
      const e = err as ApiError;
      const code = (err as { code?: unknown })?.code;
      const firebaseCode =
        typeof code === "string" && code.startsWith("auth/") ? code : undefined;
      setMessage(
        e.status === 401
          ? t("Sign in to continue.", "जारी रखने के लिए लॉग इन करें।")
          : e.status === 403
            ? t("Your account cannot do that.", "आपके खाते को इसकी अनुमति नहीं है।")
            : e.status === 409
              ? t(
                  "This changed or is unavailable. Refresh and check the details.",
                  "स्थिति बदल गई या उपलब्ध नहीं है। विवरण फिर से देखें।",
                )
              : e.status === 400
                ? t(
                    "Check the details and try again.",
                    "विवरण जाँचें और फिर कोशिश करें।",
                  )
                : firebaseCode
                  ? t(
                      `Firebase sign-in failed (${firebaseCode}). Check Firebase phone sign-in, the authorized domain, SMS region policy, and billing/quota settings.`,
                      `Firebase लॉगिन विफल हुआ (${firebaseCode})। Phone sign-in, अधिकृत डोमेन, SMS region policy और billing/quota जाँचें।`,
                    )
                  : t(
                      "Could not connect or complete this request. Please try again.",
                      "अनुरोध पूरा नहीं हुआ। कनेक्शन जाँचें और फिर कोशिश करें।",
                    ),
      );
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, message, run };
}
export const rupees = (v: number, lang = "en") =>
  new Intl.NumberFormat(lang === "hi" ? "hi-IN" : "en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(v / 100);
export function when(v: string, lang = "en") {
  return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(v));
}
export type Place = {
  name: string;
  point: [number, number];
  /** Reported by the device when this place came from browser GPS (metres). */
  accuracyM?: number;
};
