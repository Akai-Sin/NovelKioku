import { randomBytes } from "node:crypto";
import { verifyOwner } from "../../src/infrastructure/postgres/session.ts";
import { check } from "./catalog.ts";

export async function localIdentity(owner:string,benchmark=false) {
  const admin = process.env.NK_TARGET_ADMIN, apikey = process.env.NK_TEST_KEY;
  check(admin && apikey);
  const auth = {origin:"http://127.0.0.1:54321",apiKey:apikey};
  const account = {email:benchmark?"nk-"+randomBytes(12).toString("hex")+"@example.com":"nk-restored@example.com",password:randomBytes(32).toString("hex")};
  async function post(path: string, key: string, data: object) {
    const response = await fetch(auth.origin + "/auth/v1/" + path,{
      method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify(data),redirect:"error",signal:AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("RESTORE_AUTH_" + response.status);
    const value: unknown = await response.json();
    check(value && typeof value === "object");
    return value;
  }
  const user = await post("admin/users",admin,{...account,id:owner,email_confirm:true});
  check("id" in user && user.id === owner);
  const session = await post("token?grant_type=password",apikey,account);
  check("access_token" in session && typeof session.access_token === "string");
  const token = session.access_token;
  check(await verifyOwner(auth,token) === owner);
  const peer=await post("token?grant_type=password",apikey,account);
  check("access_token" in peer && typeof peer.access_token==="string" && peer.access_token!==token);
  const peerToken=peer.access_token;
  check(await verifyOwner(auth,peerToken)===owner);
  return { auth,token,peerToken };
}
