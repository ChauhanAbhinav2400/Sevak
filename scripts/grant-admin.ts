import "dotenv/config";
import { firebase } from "../packages/runtime/auth";
async function main() {
  const uid = process.argv[2];
  if (!uid) throw Error("Supply an existing Firebase UID");
  const user = await firebase().getUser(uid);
  await firebase().setCustomUserClaims(uid, {
    ...user.customClaims,
    admin: true,
  });
  console.log(
    "Administrator claim granted to supplied UID. Sign in again to refresh the token.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
