import {
  randomInt,
  randomBytes,
  createHmac,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
} from "node:crypto";
export function secrets(master: string) {
  if (master.length < 32)
    throw Error("CODE_SECRET needs at least 32 characters");
  return (label: string) => createHmac("sha256", master).update(label).digest();
}
export function issue(
  master: string,
  id: string,
  purpose: string,
  ...excluded: string[]
) {
  let code = "";
  do {
    code = randomInt(1000000).toString().padStart(6, "0");
  } while (excluded.includes(code));
  const key = secrets(master),
    aad = Buffer.from(id + "/" + purpose),
    iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("encryption"), iv);
  cipher.setAAD(aad);
  const encrypted = Buffer.concat([
    iv,
    cipher.update(code, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
  const digest = createHmac("sha256", key("verification"))
    .update(aad)
    .update(code)
    .digest("hex");
  return { code, digest, encrypted };
}
export function open(
  master: string,
  id: string,
  purpose: string,
  encrypted: string,
) {
  const b = Buffer.from(encrypted, "base64");
  const c = createDecipheriv(
    "aes-256-gcm",
    secrets(master)("encryption"),
    b.subarray(0, 12),
  );
  c.setAAD(Buffer.from(id + "/" + purpose));
  c.setAuthTag(b.subarray(-16));
  return Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString(
    "utf8",
  );
}
export function valid(
  master: string,
  id: string,
  purpose: string,
  code: string,
  digest: string,
) {
  const actual = createHmac("sha256", secrets(master)("verification"))
    .update(id + "/" + purpose)
    .update(code)
    .digest();
  return timingSafeEqual(actual, Buffer.from(digest, "hex"));
}
