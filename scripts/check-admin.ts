import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { validBatch } from "../src/lib/factor-codes.ts";
import { chapterKey } from "../src/lib/volumes.ts";
import { newestPublications, relatedStories } from "../src/lib/story.ts";
import { initialView } from "../src/app/(catalog)/initial-view.ts";
import { storyService } from "../src/infrastructure/postgres/stories.ts";
import { keyring } from "../src/infrastructure/postgres/envelope.ts";
import { randomBytes } from "node:crypto";
import {
  accounts,
  FactorRequired,
} from "../src/infrastructure/postgres/accounts.ts";

const apiKey = process.env.NK_TEST_KEY;
const secret = process.env.NK_ACCOUNT_TEST;
const previous = process.env.NK_TEST_OLD;
assert.ok(apiKey && secret && previous);
const origin = "http://127.0.0.1:54321";
const service = accounts({ origin, apiKey, secret });
const mac = (scope: string, value: string) =>
  createHmac("sha256", secret)
    .update(scope + "\0" + value)
    .digest("hex");
const name = "editor_test";
const email = mac("alias", name).slice(0, 48) + "@accounts.invalid";
if (process.argv[2] === "alias") {
  console.log(createHash("sha256").update(email).digest("hex"));
} else {
  assert.equal(process.argv[2], "verify");
  const password = randomUUID().slice(0, 14);
  const signup = async (alias: string) => {
    const response = await fetch(origin + "/auth/v1/signup", {
      method: "POST",
      headers: { apikey: apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        email: alias,
        password: mac("password", name + "\0" + password),
      }),
      signal: AbortSignal.timeout(6000),
    });
    await response.body?.cancel();
    return response.ok;
  };
  assert.ok(!(await signup(randomUUID() + "@accounts.invalid")));
  assert.ok(await signup(email));
  assert.ok(!(await signup(randomUUID() + "@accounts.invalid")));
  await assert.rejects(
    service.enter("register", "blocked", previous, "isolated"),
  );
  await assert.rejects(
    service.enter("login", "reader_two", previous, "isolated"),
  );
  const handle = await service.enter("login", name, password, "isolated");
  assert.ok(handle);
  assert.deepEqual(await service.shelf(handle, "list"), { name, books: [] });
  // The disposable Auth instance issues 60-second access tokens.
  const before = await service.identity(handle);
  assert.ok(before);
  await delay(62000);
  const [firstTab, secondTab] = await Promise.all([
    service.identity(handle),
    accounts({ origin, apiKey, secret }).identity(handle),
  ]);
  assert.ok(
    firstTab &&
      secondTab &&
      firstTab.id === before.id &&
      firstTab.token !== before.token &&
      secondTab.token === firstTab.token,
  );
  assert.deepEqual(await service.shelf(handle, "list"), { name, books: [] });
  console.log("PERSISTENT_SESSION_CONCURRENT_REFRESH_OK");
  let interruptErase = true;
  const copies = new Map<string, Uint8Array>();
  const ring = () => ({ active: 1, keys: [{ id: 1, raw: randomBytes(32) }] });
  const stories = storyService(
    { origin, apiKey, secret },
    {
      async createEnvelope(path, bytes) {
        if (!copies.has(path)) copies.set(path, bytes);
      },
      async eraseRevision(path) {
        copies.delete(path);
        if (interruptErase) {
          interruptErase = false;
          throw new Error("INTERRUPTED_ERASE");
        }
      },
      async getEnvelope(path) {
        return copies.get(path) ?? null;
      },
    },
    keyring({ wrapping: ring(), fingerprints: ring() }),
  );
  assert.deepEqual(await stories.mine(handle), []);
  assert.deepEqual(await stories.library(handle), {
    name,
    books: [],
    owned: [],
  });
  const record = {
    action: "publish",
    account: name,
    request: randomUUID(),
    book: null,
    base: null,
    rights: true,
    content: {
      title: "Buổi sáng",
      summary: "",
      chapters: [{ title: "Nắng", text: "Nắng trên sân." }],
      visible: true,
    },
  };
  const png = readFileSync(new URL("../public/icon.png", import.meta.url));
  const source = (size: number) =>
    "data:image/png;base64," +
    Buffer.concat([png, Buffer.alloc(size - png.length)]).toString("base64");
  assert.equal(
    await stories.write(handle, { ...record, cover: source(200001) }),
    "invalidCover",
  );
  const creation = { ...record, cover: source(200000) };
  const first = await stories.write(handle, creation);
  assert.ok(first && typeof first === "object");
  assert.equal((await stories.read(first.id))?.title, record.content.title);
  const art = (await stories.read(first.id))?.cover;
  assert.ok(art?.startsWith("data:image/webp;base64,"));
  const published = (await stories.catalog()).find(
    (row) => row.id === first.id,
  );
  assert.ok(published?.firstPublished);
  const thumb = published.cover;
  assert.ok(thumb && thumb.length <= 9600);
  assert.deepEqual(await stories.write(handle, creation), first);
  const changed = await stories.write(handle, {
    ...record,
    book: first.id,
    base: first.version,
    request: randomUUID(),
    content: { ...record.content, visible: false },
  });
  assert.ok(changed && typeof changed === "object");
  assert.equal(await stories.read(first.id), undefined);
  copies.clear();
  assert.equal(
    (await stories.read(first.id, handle, true))?.title,
    record.content.title,
  );
  const library = await stories.library(handle);
  assert.equal(library?.owned[0]?.id, first.id);
  assert.equal(library?.owned[0]?.visible, false);
  const studio = "/novel/" + first.id + "/studio";
  const view = await initialView(stories, handle, studio);
  assert.ok(view && "edition" in view && view.edition.id === first.id);
  assert.equal(view.edition.visible, false);
  assert.equal(view.edition.cover, art);
  assert.equal(
    await stories.canExport(handle, first.id, changed.version),
    true,
  );
  assert.equal(await stories.canExport(handle, first.id, first.version), false);
  console.log("PRIVATE_DRAFT_EXPORT_ACCESS_OK");
  assert.equal(library?.owned[0]?.cover, thumb);
  assert.ok(!(await stories.catalog()).some((row) => row.id === first.id));
  const clear = await stories.write(handle, {
    ...record,
    book: first.id,
    base: changed.version,
    request: randomUUID(),
    cover: null,
    content: { ...record.content, visible: false },
  });
  assert.ok(clear && typeof clear === "object");
  assert.equal((await stories.read(first.id, handle))?.cover, undefined);
  console.log("STORY_COVER_REPLAY_VISIBILITY_OK");
  for (const path of ["/login", "/import-novel", "/novel/1001"]) {
    assert.deepEqual(await initialView(stories, handle, path), {
      name,
      books: [],
    });
  }
  assert.equal(await initialView(stories, handle, "/"), undefined);
  assert.equal(
    await initialView(stories, handle, studio + "/extra"),
    undefined,
  );
  const other = await stories.write(handle, {
    ...record,
    request: randomUUID(),
  });
  assert.ok(other && typeof other === "object");
  const restore = await stories.write(handle, {
    ...creation,
    book: first.id,
    base: clear.version,
    request: randomUUID(),
  });
  assert.ok(restore && typeof restore === "object");
  const last = await stories.write(handle, {
    ...record,
    book: first.id,
    base: restore.version,
    request: randomUUID(),
  });
  assert.ok(last && typeof last === "object");
  const republished = await stories.catalog();
  assert.equal(
    republished.find((item) => item.id === first.id)?.firstPublished,
    published.firstPublished,
  );
  assert.deepEqual(
    newestPublications(
      republished.filter(
        (item) => item.id === first.id || item.id === other.id,
      ),
    ).map((item) => item.id),
    [other.id, first.id],
  );
  console.log("FIRST_PUBLICATION_STABLE_OK");
  await service.shelf(handle, "add", first.id);
  const erase = {
    action: "eraseStory",
    account: name,
    book: first.id,
    base: last.version,
    confirm: true,
  };
  assert.equal(await stories.erase("", erase), undefined);
  assert.equal(
    await stories.erase(handle, { ...erase, account: "different" }),
    undefined,
  );
  assert.equal(
    await stories.erase(handle, { ...erase, confirm: false }),
    undefined,
  );
  assert.equal(
    await stories.erase(handle, { ...erase, base: clear.version }),
    "conflict",
  );
  assert.ok(await stories.read(first.id));
  const progress = {
    chapter: 1,
    key: 87231,
    y: 120,
    width: 360,
    height: 500,
    start: 330,
    paragraph: -1,
    offset: 0,
    top: 0,
  };
  const savedProgress = await service.reading(handle, {
    book: first.id,
    revision: 0,
    value: progress,
  });
  assert.deepEqual(
    (await service.reading(handle))[first.id]?.value,
    savedProgress[first.id]?.value,
  );
  await assert.rejects(stories.erase(handle, erase), /INTERRUPTED_ERASE/);
  assert.equal(await stories.read(first.id), undefined);
  assert.equal(await stories.read(first.id, handle), undefined);
  assert.equal(
    (await stories.mine(handle))?.find((row) => row.id === first.id)?.erasing,
    last.version,
  );
  assert.equal(await stories.erase(handle, erase), "more");
  assert.equal(await stories.erase(handle, erase), "done");
  assert.equal(await stories.erase(handle, erase), "done");
  assert.equal(await stories.write(handle, creation), undefined);
  assert.ok(!(await stories.mine(handle))?.some((row) => row.id === first.id));
  assert.deepEqual((await service.shelf(handle, "list"))?.books, []);
  assert.equal(copies.size, 1);
  assert.equal((await service.reading(handle))[first.id], undefined);
  assert.ok(await stories.read(other.id));
  console.log("STORY_ERASE_RETRY_ISOLATION_OK");
  const long = await stories.write(handle, {
    ...record,
    request: randomUUID(),
    content: {
      ...record.content,
      chapters: [{ title: "Mưa", text: "Đêm ".repeat(110000) }],
    },
  });
  assert.ok(long && typeof long === "object");
  let removed = await stories.erase(handle, {
    ...erase,
    book: long.id,
    base: long.version,
  });
  while (removed === "more")
    removed = await stories.erase(handle, {
      ...erase,
      book: long.id,
      base: long.version,
    });
  assert.equal(removed, "done");
  assert.equal(copies.size, 1);
  console.log("SEGMENTED_ERASE_OK");
  await service.logout(handle);
  assert.equal(await initialView(stories, handle, studio), undefined);
  console.log("VERIFIED_DOCUMENT_VIEWS_OK");
  assert.equal(await stories.library(handle), undefined);
  console.log("VERIFIED_LIBRARY_SNAPSHOT_OK");
  assert.equal(await stories.read(first.id, handle), undefined);
  assert.ok(!(await service.shelf(handle, "list")));
  console.log("SINGLE_ADMIN_ONLY_OK");

  const firstLogin = await service.enter("login", name, password, "isolated");
  assert.ok(firstLogin);
  const saved = await service.manage(firstLogin, {
    action: "saveProfile",
    displayName: "Người kiểm thử",
    avatar: null,
  });
  assert.ok("displayName" in saved && saved.displayName === "Người kiểm thử");
  assert.equal(
    (await service.profile(firstLogin)).displayName,
    "Người kiểm thử",
  );
  assert.ok(await initialView(stories, firstLogin, "/account"));
  let replacement: string = randomUUID();
  await service.manage(firstLogin, {
    action: "password",
    password,
    nextPassword: replacement,
  });
  await assert.rejects(service.profile(firstLogin));
  const next = await service.enter("login", name, replacement, "isolated");
  assert.ok(next);
  console.log("ADMIN_PROFILE_PASSWORD_OK");
  const mail: string[] = [];
  async function capture(_email: string, code: string) {
    mail.push(code);
  }
  const recovery = (
    session: string,
    op: string,
    user: string,
    values: Record<string, string> = {},
  ) =>
    service.recovery(
      session,
      { op, name: user, ...values },
      "synthetic",
      capture,
    );
  async function bind(
    session: string,
    user: string,
    password: string,
    email: string,
  ) {
    assert.ok(await recovery(session, "bind", user, { email, password }));
    const code = mail.pop();
    assert.ok(code);
    await recovery("", "forgot", user, { email });
    assert.equal(mail.length, 0);
    assert.ok(await recovery(session, "confirm", user, { code }));
    assert.ok(!(await recovery(session, "confirm", user, { code })));
    assert.deepEqual(await recovery(session, "status", user), {
      verified: true,
      pending: false,
      email,
    });
  }
  const ownerMail = "owner@example.org";
  await bind(next, name, replacement, ownerMail);
  const setup = await service.manage(next, {
    action: "enroll",
    password: replacement,
  });
  assert.ok(
    "secret" in setup &&
      typeof setup.secret === "string" &&
      typeof setup.qr === "string" &&
      setup.qr.startsWith("data:image/svg+xml;base64,"),
  );
  const svg = Buffer.from(setup.qr.split(",")[1] ?? "", "base64").toString(
    "utf8",
  );
  assert.ok(svg.includes("<svg") && svg.includes("</svg>"));
  // Only the fresh loopback fixture participates. Never log the QR or the code.
  const firstSecret = setup.secret;
  async function nextCode(secret = firstSecret) {
    const bits = Array.from(secret.replace(/=+$/, ""), (c) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        .indexOf(c)
        .toString(2)
        .padStart(5, "0"),
    ).join("");
    const fixtureKey = Buffer.from(
      (bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)),
    );

    await delay(31000 - (Date.now() % 30000));
    const step = Buffer.alloc(8);
    step.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
    const digest = createHmac("sha1", fixtureKey).update(step).digest();
    const value = digest.readUInt32BE(digest.readUInt8(19) & 15) & 0x7fffffff;
    return String(value % 1000000).padStart(6, "0");
  }
  await service.manage(next, {
    action: "activate",
    factor: setup.factor,
    code: await nextCode(),
  });
  await assert.rejects(service.profile(next));
  await recovery("", "forgot", name, { email: ownerMail });
  const ticket = mail.pop();
  assert.ok(ticket);
  replacement = randomUUID();
  assert.ok(
    await recovery("", "redeem", name, { code: ticket, password: replacement }),
  );
  assert.ok(
    !(await recovery("", "redeem", name, {
      code: ticket,
      password: replacement,
    })),
  );
  console.log("ADMIN_RECOVERY_OK");
  await assert.rejects(
    service.enter("login", name, replacement, "isolated"),
    FactorRequired,
  );
  const verified = await service.enter(
    "login",
    name,
    replacement,
    "isolated",
    await nextCode(),
  );
  assert.ok(verified && (await service.profile(verified)).twoFactor);
  process.env.NK_GOOGLE_CLIENT = "isolated";
  process.env.NK_GOOGLE_SECRET = randomUUID();
  process.env.NK_ADMIN_NAME = name;
  async function oauth(
    sub: string,
    session = "",
    accountName?: string,
    current?: string,
  ) {
    const start = await service.google(
      session,
      { op: "start", name: accountName, password: current },
      sub,
      "",
    );
    assert.ok(start && "url" in start);
    const params = new URL(start.url).searchParams;
    assert.equal(params.get("scope"), "openid email");
    assert.equal(params.get("code_challenge_method"), "S256");
    const state = params.get("state");
    const original = globalThis.fetch;
    try {
      globalThis.fetch = async (input, init) => {
        if (input === "https://oauth2.googleapis.com/token") {
          assert.ok(init?.body instanceof URLSearchParams);
          assert.equal(
            createHash("sha256")
              .update(init.body.get("code_verifier") ?? "")
              .digest("base64url"),
            params.get("code_challenge"),
          );
          return Response.json({ access_token: "synthetic" });
        }
        if (input === "https://openidconnect.googleapis.com/v1/userinfo")
          return Response.json({
            sub,
            email: "shared@example.org",
            email_verified: true,
          });
        assert.ok(String(input).startsWith(origin + "/"));
        return original(input, init);
      };
      assert.ok(
        !(await service.google(
          session,
          { op: "finish", state: "invalid", code: "fixture" },
          sub + "-invalid",
          start.flow,
        )),
      );
      return await service.google(
        session,
        { op: "finish", state, code: "fixture" },
        sub,
        start.flow,
      );
    } finally {
      globalThis.fetch = original;
    }
  }
  const linkedOwner = await oauth("admin_google", verified, name, replacement);
  assert.ok(linkedOwner && "linked" in linkedOwner && linkedOwner.linked);
  assert.deepEqual(
    await service.google(verified, { op: "status", name }, "synthetic", ""),
    { linked: true, email: "shared@example.org" },
  );
  const factor = await oauth("admin_google");
  assert.ok(factor && "ticket" in factor && factor.ticket);
  const elevated = await service.google(
    "",
    { op: "factor", code: await nextCode() },
    "admin_google",
    factor.ticket,
  );
  assert.ok(
    elevated && "session" in elevated && elevated.session && !elevated.reader,
  );
  assert.ok((await service.profile(elevated.session)).twoFactor);
  const otherAdmin = elevated.session;
  assert.ok(
    !(await service.google(
      "",
      { op: "factor", code: "000000" },
      "admin_google",
      factor.ticket,
    )),
  );
  console.log("GOOGLE_ADMIN_TOTP_OK");
  const query = { action: "backupCodes", op: "count" };
  const issue = { action: "backupCodes", op: "issue", password: replacement };
  await assert.rejects(service.backupCodes(next, query));
  assert.equal((await service.backupCodes(verified, query)).count, 0);
  const original = (await service.backupCodes(verified, issue)).codes;
  assert.ok(validBatch(original));
  const renewed = (await service.backupCodes(verified, issue)).codes;
  assert.ok(validBatch(renewed));
  assert.ok(!original.some((c) => renewed.includes(c)));
  assert.equal((await service.backupCodes(verified, query)).count, 8);
  const owner = await service.identity(verified);
  assert.ok(owner);
  const consume = async (value: string) => {
    const r = await fetch(origin + "/rest/v1/rpc/nk_factor_codes", {
      method: "POST",
      headers: { apikey: apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        proof: mac("rpc", "v1"),
        op: "consume",
        handle: mac(
          "factor-code",
          setup.factor + ":" + value.replaceAll("-", ""),
        ),
        payload: { id: owner.id, factor: setup.factor },
      }),
      signal: AbortSignal.timeout(6000),
    });
    assert.ok(r.ok);
    return (await r.json()) === true;
  };
  const oldCode = original[0],
    newCode = renewed[0];
  assert.ok(oldCode && newCode);
  assert.equal(await consume(oldCode), false);
  const attempts = await Promise.all([consume(newCode), consume(newCode)]);
  assert.equal(attempts.filter(Boolean).length, 1);
  assert.equal((await service.backupCodes(verified, query)).count, 7);
  console.log("FACTOR_CODES_ONCE_OK");
  const backup = renewed[1];
  assert.ok(backup);
  const lost = (value: string, password = replacement) =>
    service.lostFactor(name, password, value, "isolated");
  assert.ok(!(await lost(oldCode)));
  assert.ok(!(await lost(newCode)));
  await assert.rejects(lost(backup, randomUUID()));
  assert.equal((await service.backupCodes(verified, query)).count, 7);
  assert.ok(await lost(backup));
  await assert.rejects(service.profile(verified));
  await assert.rejects(service.profile(otherAdmin));
  assert.ok(!(await lost(backup)));
  console.log("LOST_AUTHENTICATOR_OK");
  const final = await service.enter("login", name, replacement, "isolated");
  assert.ok(final && !(await service.profile(final)).twoFactor);
  await assert.rejects(service.backupCodes(final, query));
  // Disposable local provider only. Cross both former creation caps and a page boundary.
  const created = new Set<number>();
  for (let i = 0; i < 121; i++) {
    const saved = await stories.write(final, {
      ...record,
      request: randomUUID(),
      content: {
        ...record.content,
        title: "Truyện thử " + (i + 1),
        discovery: {
          writer: "",
          status: "",
          genres:
            i === 0 || i === 120
              ? ["Kỳ ảo", "Tình cảm"]
              : i === 1 || i === 119
                ? ["Kỳ ảo"]
                : ["Đời thường"],
        },
      },
    });
    assert.ok(saved && typeof saved === "object");
    created.add(saved.id);
  }
  assert.equal(created.size, 121);
  const publicRows = await stories.catalog();
  assert.ok(
    publicRows
      .filter((item) => created.has(item.id))
      .every((item) => item.firstPublished),
  );
  const ownRows = await stories.mine(final);
  assert.equal(publicRows.filter((item) => created.has(item.id)).length, 121);
  assert.equal(ownRows?.filter((item) => created.has(item.id)).length, 121);
  const ids = [...created];
  const newest = newestPublications(publicRows);
  assert.deepEqual(newest.map((row) => row.id), ids.slice(-6).reverse());
  const latestStory = newest[0];
  assert.ok(latestStory?.discovery);
  // The oldest match shares two genres. Newer one-genre matches span pages.
  const related = relatedStories(
    publicRows,
    latestStory.id,
    latestStory.discovery.genres,
  );
  assert.deepEqual(related.map((row) => row.id), [ids[0], ids[119], ids[1]]);
  console.log("PUBLIC_DISCOVERY_RANKING_OK");
  console.log("CATALOG_121_STORIES_OK");
  const mark = {
    chapter: 2,
    key: 332415,
    y: 500,
    width: 328,
    height: 1100,
    start: 320,
    paragraph: 0,
    offset: 63,
    top: -3,
  };
  const peer = accounts({ origin, apiKey, secret });
  const a = await peer.readerEnter(
    true,
    "reader_alpha",
    password,
    "reader-test",
  );
  const b = await peer.readerEnter(
    true,
    "reader_beta",
    password,
    "reader-test",
  );
  assert.ok(a && b);
  assert.equal(
    await peer.readerEnter(true, "reader_alpha", password, "reader-test"),
    undefined,
  );
  assert.equal(
    await peer.readerEnter(false, "reader_alpha", randomUUID(), "reader-test"),
    undefined,
  );
  const lists = {
    revision: 0,
    favorites: [1001],
    collections: [{ name: "Mùa hạ", books: [1002] }],
  };
  const nextLists = await peer.personal(a, lists, "reader_alpha");
  assert.equal(nextLists.data.revision, 1);
  assert.equal((await peer.personal(b)).data.favorites.length, 0);
  await assert.rejects(peer.personal(b, lists, "reader_alpha"));
  await assert.rejects(peer.personal(a, lists, null));
  assert.equal(await peer.identity(a), undefined);
  const second = await peer.readerEnter(
    false,
    "reader_alpha",
    password,
    "reader-test",
  );
  assert.ok(second);
  assert.deepEqual(await peer.personal(second), nextLists);
  assert.deepEqual(
    await peer.personal(second, { ...lists, favorites: [] }, "reader_alpha"),
    nextLists,
  );
  assert.deepEqual(await peer.reading(a), {});
  await peer.reading(a, { book: 0, revision: 0, value: "32" }, "reader_alpha");
  const imported = await peer.reading(
    a,
    { book: 1001, revision: 0, value: { ...mark, readAt: 1234, end: 1 } },
    "reader_alpha",
    true,
  );
  assert.deepEqual(imported[1001]?.value, { ...mark, readAt: 1234, end: 1 });
  const otherDevice = await peer.reading(second);
  assert.equal(otherDevice[0]?.value, "32");
  assert.deepEqual(otherDevice[1001], imported[1001]);
  const back = await peer.reading(
    second,
    { book: 1001, revision: 1, value: { ...mark, chapter: 1, y: 30 } },
    "reader_alpha",
  );
  assert.equal(back[1001]?.revision, 2);
  assert.deepEqual(
    await peer.reading(
      a,
      { book: 1001, revision: 1, value: mark },
      "reader_alpha",
    ),
    back,
  );
  assert.deepEqual(await peer.reading(b), {});
  await assert.rejects(
    peer.reading(b, { book: 0, revision: 0, value: "30" }, "reader_alpha"),
  );
  await assert.rejects(
    peer.reading(final, { book: 0, revision: 0, value: "30" }, "reader_alpha"),
  );
  const one = { books: [1001], all: false };
  await assert.rejects(peer.clearHistory(b, one, "reader_alpha"));
  await assert.rejects(peer.clearHistory(a, one));
  await assert.rejects(
    peer.clearHistory(a, { books: [0], all: true }, "reader_alpha"),
  );
  const cleared = await peer.clearHistory(second, one, "reader_alpha");
  assert.deepEqual(cleared[1001], { revision: 3, value: "removed" });
  assert.equal(cleared[0]?.value, "32");
  assert.deepEqual(await peer.personal(second), nextLists);
  assert.deepEqual(await peer.reading(b), {});
  for (const revision of [0, 2]) {
    const old = await peer.reading(
      a,
      { book: 1001, revision, value: mark },
      "reader_alpha",
      revision === 0,
    );
    assert.deepEqual(old[1001], cleared[1001]);
  }
  await peer.reading(
    a,
    { book: 1001, revision: 3, value: mark },
    "reader_alpha",
  );
  await peer.reading(
    a,
    { book: 1002, revision: 0, value: mark },
    "reader_alpha",
  );
  await peer.clearHistory(second, { books: [], all: true }, "reader_alpha");
  const after = await peer.reading(a);
  assert.equal(after[1001]?.value, "removed");
  assert.equal(after[1002]?.value, "removed");
  assert.equal(after[0]?.value, "32");
  const follow = { ...lists, revision: 1, favorites: [other.id] };
  const followed = await peer.personal(a, follow, "reader_alpha");
  assert.deepEqual(followed.notices, []);
  const old = {
    title: "Nắng",
    text: "Nắng trên sân.",
    id: chapterKey("Nắng", "Nắng trên sân."),
  };
  const added = { title: "Mưa", text: "Mưa nhẹ.", id: 17 };
  const updateStory = (
    base: string,
    chapters: (typeof old)[],
    visible = true,
  ) => ({
    ...record,
    request: randomUUID(),
    book: other.id,
    base,
    content: { ...record.content, chapters, visible },
  });
  const addition = updateStory(other.version, [old, added]);
  const publishedUpdate = await stories.write(final, addition);
  assert.ok(publishedUpdate && typeof publishedUpdate === "object");
  assert.deepEqual(await stories.write(final, addition), publishedUpdate);
  const notice = { book: other.id, version: publishedUpdate.version };
  assert.deepEqual((await peer.personal(second)).notices, [
    { ...notice, count: 1, ranges: [[2, 2]] },
  ]);
  assert.deepEqual((await peer.personal(b)).notices, []);
  await assert.rejects(
    peer.personal(b, { ...notice, revision: 2 }, "reader_alpha"),
  );
  const moved = [{ ...added, title: "Gió", text: "Gió nhẹ." }, old];
  const edit = await stories.write(
    final,
    updateStory(publishedUpdate.version, moved),
  );
  assert.ok(edit && typeof edit === "object");
  const staleNotice = await peer.personal(
    second,
    { ...notice, revision: 2 },
    "reader_alpha",
  );
  assert.deepEqual(staleNotice.notices, [
    { ...notice, version: edit.version, count: 1, ranges: [[1, 1]] },
  ]);
  const seen = await peer.personal(
    a,
    { ...notice, version: edit.version, revision: 2 },
    "reader_alpha",
  );
  assert.deepEqual(seen.notices, []);
  assert.deepEqual(await peer.personal(second), seen);
  assert.deepEqual(await peer.reading(a), after);
  const draft = await stories.write(
    final,
    updateStory(edit.version, [...moved, { ...old, id: 18 }], false),
  );
  assert.ok(draft && typeof draft === "object");
  assert.deepEqual((await peer.personal(a)).notices, []);
  const restored = await stories.write(
    final,
    updateStory(draft.version, [...moved, { ...old, id: 18 }]),
  );
  assert.ok(restored && typeof restored === "object");
  assert.deepEqual((await peer.personal(a)).notices, [
    { ...notice, version: restored.version, count: 1, ranges: [[3, 3]] },
  ]);
  const withdraw = await stories.write(
    final,
    updateStory(restored.version, moved, false),
  );
  assert.ok(withdraw && typeof withdraw === "object");
  assert.deepEqual((await peer.personal(second)).notices, []);
  console.log("CHAPTER_NOTICES_ISOLATION_OK");
  const readerDevices = {
    action: "devices",
    op: "list",
    name: "reader_alpha",
  } as const;
  await peer.devices(a, "Android Chrome/120");
  const active = await peer.devices(
    second,
    "Windows Firefox/120",
    readerDevices,
  );
  assert.ok(active && active.length === 2);
  const here = active.find((row) => row.current);
  const otherSession = active.find((row) => !row.current);
  assert.ok(
    here &&
      otherSession &&
      otherSession.label === "Chrome · Android" &&
      otherSession.seen,
  );
  assert.equal(await peer.devices(b, "", readerDevices), undefined);
  const foreign = await peer.devices(b, "", {
    ...readerDevices,
    name: "reader_beta",
  });
  const outside = foreign?.find((row) => row.current);
  assert.ok(outside);
  const kick = {
    ...readerDevices,
    op: "revoke",
    current: here.id,
    target: otherSession.id,
  } as const;
  assert.equal(
    await peer.devices(second, "", { ...kick, target: outside.id }),
    undefined,
  );
  assert.equal(
    await peer.devices(second, "", { ...kick, target: here.id }),
    undefined,
  );
  assert.equal(
    await peer.devices(a, "", {
      ...readerDevices,
      op: "others",
      current: here.id,
    }),
    undefined,
  );
  assert.equal((await peer.devices(second, "", kick))?.length, 1);
  assert.ok(await peer.personal(b));
  assert.ok(await peer.personal(second));
  assert.equal(await peer.devices(a, "", readerDevices), undefined);
  console.log("READER_SESSION_REVOCATION_OK");
  await peer.readerLogout(a);
  await assert.rejects(peer.clearHistory(a, one, "reader_alpha"));
  await assert.rejects(peer.reading(a));
  console.log("READER_PROGRESS_ISOLATION_OK");
  await assert.rejects(peer.personal(a));
  assert.equal((await peer.personal(final, lists)).data.revision, 1);
  console.log("READER_COLLECTION_ISOLATION_OK");
  assert.deepEqual(await service.reading(final), {});
  await service.reading(final, { book: 0, revision: 0, value: "29" });
  await service.reading(final, { book: 1001, revision: 0, value: mark });
  const peerSession = await peer.enter("login", name, replacement, "peer");
  assert.ok(peerSession && peerSession !== final);
  const snapshot = await peer.reading(peerSession);
  const position = snapshot[1001]?.value;
  assert.ok(
    position &&
      typeof position === "object" &&
      position.readAt &&
      position.readAt > 0,
  );
  assert.deepEqual(position, { ...mark, readAt: position.readAt, end: 0 });
  const newer = await peer.reading(peerSession, {
    book: 1002,
    revision: 0,
    value: { ...mark, end: 1, readAt: 1 },
  });
  const recent = newer[1002]?.value;
  assert.ok(
    recent &&
      typeof recent === "object" &&
      recent.readAt &&
      recent.readAt > position.readAt &&
      recent.end === 1,
  );
  const conflict = await service.reading(final, {
    book: 1001,
    revision: 0,
    value: { ...mark, end: 1 },
  });
  assert.deepEqual(conflict[1001], snapshot[1001]);
  console.log("READING_RECENCY_OK");
  assert.equal(snapshot[0]?.value, "29");
  const stale = await peer.reading(peerSession, {
    book: 0,
    revision: 0,
    value: "18",
  });
  assert.equal(stale[0]?.value, "29");
  const removedHistory = await service.clearHistory(final, one);
  assert.equal(removedHistory[1001]?.value, "removed");
  assert.deepEqual(removedHistory[1002], newer[1002]);
  assert.deepEqual(
    (
      await peer.reading(peerSession, { book: 1001, revision: 1, value: mark })
    )[1001],
    removedHistory[1001],
  );
  const empty = await peer.clearHistory(peerSession, {
    books: [1001, 1002],
    all: true,
  });
  assert.equal(empty[1002]?.value, "removed");
  assert.equal(empty[0]?.value, "29");
  console.log("HISTORY_REMOVAL_ISOLATION_OK");
  await assert.rejects(
    service.reading(final, { book: 0, revision: 1, value: "90" }),
  );
  await assert.rejects(service.reading(handle));
  await assert.rejects(peer.reading(randomBytes(32).toString("hex")));
  const adminDevices = { action: "devices", op: "list", name } as const;
  const devices = await peer.devices(
    peerSession,
    "Windows Chrome/122",
    adminDevices,
  );
  const current = devices?.find((row) => row.current);
  assert.ok(current && devices && devices.length >= 2);
  assert.equal(
    await peer.devices(peerSession, "", {
      ...adminDevices,
      op: "revoke",
      current: current.id,
      target: outside.id,
    }),
    undefined,
  );
  const remaining = await peer.devices(peerSession, "", {
    ...adminDevices,
    op: "others",
    current: current.id,
  });
  assert.ok(
    remaining && remaining.length === 1 && remaining[0]?.id === current.id,
  );
  await assert.rejects(service.reading(final));
  assert.ok(await peer.personal(second));
  console.log("ADMIN_SESSION_REVOCATION_OK");
  await service.logout(final);
  await assert.rejects(service.reading(final));
  assert.equal((await peer.reading(peerSession))[0]?.value, "29");
  const again = await peer.manage(peerSession, {
    action: "enroll",
    password: replacement,
  });
  assert.ok("secret" in again && typeof again.secret === "string");
  await peer.manage(peerSession, {
    action: "activate",
    factor: again.factor,
    code: await nextCode(again.secret),
  });
  const signedAgain = await peer.enter(
    "login",
    name,
    replacement,
    "recovery-test",
    await nextCode(again.secret),
  );
  assert.ok(signedAgain);
  assert.equal((await peer.backupCodes(signedAgain, query)).count, 0);
  await peer.manage(signedAgain, {
    action: "disable",
    password: replacement,
    code: await nextCode(again.secret),
  });
  await assert.rejects(peer.profile(signedAgain));
  console.log("RE_ENROLL_DISABLE_OK");
  await peer.logout(peerSession);
  const readerName = "reader_recovery";
  const oldReader = await peer.readerEnter(
    true,
    readerName,
    password,
    "recovery",
  );
  assert.ok(oldReader);
  const firstAddress = "reader@example.org";
  const otherAddress = "second@example.org";
  await bind(oldReader, readerName, password, firstAddress);
  await recovery("", "forgot", readerName, { email: firstAddress });
  const outdated = mail.pop();
  assert.ok(outdated);
  await bind(oldReader, readerName, password, otherAddress);
  await recovery("", "forgot", readerName, { email: firstAddress });
  assert.equal(mail.length, 0);
  const freshPassword = randomUUID();
  assert.ok(
    !(await recovery("", "redeem", readerName, {
      code: outdated,
      password: freshPassword,
    })),
  );
  await recovery("", "forgot", readerName, { email: otherAddress });
  const valid = mail.pop();
  assert.ok(valid);
  const results = await Promise.all(
    [1, 2].map(() =>
      recovery("", "redeem", readerName, {
        code: valid,
        password: freshPassword,
      }),
    ),
  );
  assert.equal(results.filter(Boolean).length, 1);
  await assert.rejects(peer.personal(oldReader));
  assert.ok(!(await peer.readerEnter(false, readerName, password, "recovery")));
  const freshReader = await peer.readerEnter(
    false,
    readerName,
    freshPassword,
    "recovery",
  );
  assert.ok(freshReader);
  assert.ok(!(await recovery(freshReader, "remove", readerName, { password })));
  assert.ok(
    await recovery(freshReader, "remove", readerName, {
      password: freshPassword,
    }),
  );
  assert.ok(
    !(await oauth("admin_google", freshReader, readerName, freshPassword)),
  );
  assert.ok(!(await oauth("reader_google")));
  const linkedReader = await oauth(
    "reader_google",
    freshReader,
    readerName,
    freshPassword,
  );
  assert.ok(linkedReader && "linked" in linkedReader && linkedReader.linked);
  assert.deepEqual(
    await peer.google(
      freshReader,
      { op: "status", name: readerName },
      "synthetic",
      "",
    ),
    { linked: true, email: "shared@example.org" },
  );
  assert.ok(
    !(await peer.google(freshReader, { op: "status", name }, "synthetic", "")),
  );
  assert.ok(
    !(await oauth("admin_google", freshReader, readerName, freshPassword)),
  );
  const signed = await oauth("reader_google");
  assert.ok(signed && "session" in signed && signed.session && signed.reader);
  assert.equal((await peer.personal(signed.session)).reader, readerName);
  const changedLink = await oauth(
    "changed_google",
    freshReader,
    readerName,
    freshPassword,
  );
  assert.ok(changedLink && "linked" in changedLink && changedLink.linked);
  assert.ok(!(await oauth("reader_google")));
  const changedLogin = await oauth("changed_google");
  assert.ok(changedLogin && "session" in changedLogin && changedLogin.reader);
  assert.ok(
    !(await peer.google(
      freshReader,
      { op: "unlink", name: readerName, password },
      "reader_google",
      "",
    )),
  );
  assert.ok(
    await peer.google(
      freshReader,
      { op: "unlink", name: readerName, password: freshPassword },
      "reader_google",
      "",
    ),
  );
  assert.ok(!(await oauth("reader_google")));
  assert.ok(!(await oauth("changed_google")));
  const unlinked = await peer.google(
    freshReader,
    { op: "status", name: readerName },
    "synthetic",
    "",
  );
  assert.ok(
    unlinked && "linked" in unlinked && !unlinked.linked && !unlinked.email,
  );
  console.log("GOOGLE_READER_LINK_OK");
  console.log("READER_RECOVERY_OK");
  console.log("PRIVATE_READER_SYNC_OK");
  console.log("ADMIN_AUTHENTICATOR_OK");
}
