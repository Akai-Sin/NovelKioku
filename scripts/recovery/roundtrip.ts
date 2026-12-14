import {verifySearch} from "./verify-search.ts";
import { stressDrafts } from "./verify-drafts.ts";
import { stressRead } from "./verify-reader.ts";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { isRevisionId } from "../../src/modules/storage/revision-validation.ts";
import { loopback } from "../../tests/support/r2-loopback.ts";
import { check } from "./catalog.ts";
import { localIdentity } from "./identity.ts";
import { interchange, snapshot } from "./operator.ts";
import { portableDrill, verifyPortableHistory } from "./portable.ts";

const owner = process.env.NK_SYNTHETIC_OWNER;
check(isRevisionId(owner) && interchange("SELECT count(*) FROM auth.users")==="0");
check(snapshot(interchange,owner).counts.every(n=>n===0));
const { auth,token,peerToken } = await localIdentity(owner);
const ring = () => ({ active:1, keys:[{ id:1,raw:randomBytes(32) }] });
const bucket = await loopback();
try {
  const encryption={ wrapping:ring(),fingerprints:ring() };
  await portableDrill({ sql:interchange,auth,token,owner,bucket,
    encryption },"clean",readFileSync(0));
  const clean=snapshot(interchange,owner);
  verifyPortableHistory(clean,true);
  check(clean.counts.join(",")==="1,2,5,4,4,0,0,0");
  console.log("PORTABLE_FRESH_IDENTITY_ROUNDTRIP_OK");
  await verifySearch(interchange,auth,token,owner,clean,()=>bucket.calls.length,"FRESH",peerToken);
  await stressRead({auth,admittedOwner:owner,encryption},token,clean,bucket,peerToken);
  await stressDrafts({auth,admittedOwner:owner,encryption},token,bucket,peerToken);
} finally { bucket.close(); }
