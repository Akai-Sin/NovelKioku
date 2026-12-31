import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { record, requireValid } from "./hosted-schema.ts";
import type { Ownership } from "./ownership.ts";
import type { CopyStore } from "./replicate.ts";
export function renewedDrive(config: unknown, encoded: string | undefined) {
  if (encoded === undefined) return config;
  record(config);
  const grant: unknown = JSON.parse(
    Buffer.from(encoded, "base64").toString("utf8"),
  );
  record(grant);
  const { client_id, client_secret, refresh_token } = grant;
  requireValid(
    Object.keys(grant).length === 3 &&
      typeof client_id === "string" &&
      client_id.length > 0 &&
      client_id === config.client_id &&
      typeof client_secret === "string" &&
      client_secret.trim().length > 0 &&
      typeof refresh_token === "string" &&
      refresh_token.trim().length > 0,
  );
  return { folder: config.folder, client_id, client_secret, refresh_token };
}
function send(url: string, options: RequestInit) {
  return fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
}
async function request(url: string, options: RequestInit) {
  const result = await send(url, options);
  if (!result.ok) throw Error("provider " + result.status);
  return result;
}
export async function driveStore(
  config: unknown,
  ledger: Ownership,
  report?: (stage: string) => void,
): Promise<CopyStore> {
  report?.("drive-auth-config");
  record(config);
  const { client_id, client_secret, refresh_token, folder } = config;
  requireValid(
    typeof folder === "string" &&
      /^[\w-]{10,100}$/.test(folder) &&
      typeof client_id === "string" &&
      typeof client_secret === "string" &&
      typeof refresh_token === "string",
  );
  report?.("drive-auth-network");
  const response = await send("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id,
      client_secret,
      refresh_token,
      grant_type: "refresh_token",
    }),
  });
  // Only fixed labels can reach the job response and logs.
  if (!response.ok) {
    if (response.status === 429 || response.status >= 500) {
      report?.("drive-auth-provider");
    } else {
      report?.("drive-auth-rejected");
      const body: unknown = await response.json();
      record(body);
      if (body.error === "invalid_grant") report?.("drive-auth-grant");
      if (body.error === "invalid_client") report?.("drive-auth-client");
    }
    throw Error("Drive authorization failed");
  }
  report?.("drive-auth-response");
  const access: unknown = await response.json();
  record(access);
  requireValid(
    typeof access.access_token === "string" && access.access_token.length > 0,
  );
  report?.("drive-auth-scope");
  requireValid(access.scope === "https://www.googleapis.com/auth/drive.file");
  const headers = { Authorization: "Bearer " + access.access_token };
  const api = "https://www.googleapis.com/drive/v3/files";
  async function upload(meta: string, bytes: Buffer) {
    const endpoint = "https://www.googleapis.com/upload/drive/v3/files?uploadType=";
    const fields = "&fields=id,version,shared,ownedByMe,headRevisionId";
    if (bytes.length > 5_000_000) {
      // One bounded transfer. Never persist the session URL or retry ambiguous writes.
      const start = await request(endpoint + "resumable" + fields, {
        method: "POST",
        headers: {
          ...headers,
          "Content-Type": "application/json; charset=UTF-8",
          "X-Upload-Content-Type": "application/octet-stream",
          "X-Upload-Content-Length": String(bytes.length),
        },
        body: meta,
      });
      const location = start.headers.get("location");
      requireValid(location);
      const url = new URL(location);
      requireValid(
        url.origin === "https://www.googleapis.com" &&
          url.pathname === "/upload/drive/v3/files" &&
          !url.username && !url.password && !!url.searchParams.get("upload_id"),
      );
      return (await request(url.href, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "application/octet-stream" },
        body: new Uint8Array(bytes),
      })).json();
    }
    const boundary = crypto.randomUUID();
    const body = Buffer.concat([
      Buffer.from(
        "--" +
          boundary +
          "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
          meta +
          "\r\n--" +
          boundary +
          "\r\nContent-Type: application/octet-stream\r\n\r\n",
      ),
      bytes,
      Buffer.from("\r\n--" + boundary + "--\r\n"),
    ]);
    return (
      await request(
        endpoint + "multipart" + fields,
        {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "multipart/related; boundary=" + boundary,
          },
          body: new Uint8Array(body),
        },
      )
    ).json();
  }
  const ids = new Map<string, string>();
  return {
    async list() {
      ids.clear();
      const parent: unknown = await (
        await request(
          api + "/" + folder + "?fields=name,ownedByMe,shared,trashed,mimeType",
          { headers },
        )
      ).json();
      record(parent);
      requireValid(
        parent.name === "Database" &&
          parent.ownedByMe === true &&
          parent.shared === false &&
          parent.trashed === false &&
          parent.mimeType === "application/vnd.google-apps.folder",
      );
      const params = new URLSearchParams({
        q: "'" + folder + "' in parents and trashed=false",
        pageSize: "1000",
        fields:
          "nextPageToken,incompleteSearch,files(id,version,name,size,shared,ownedByMe)",
      });
      const list: unknown = await (
        await request(api + "?" + params, { headers })
      ).json();
      record(list);
      requireValid(
        !list.nextPageToken &&
          !list.incompleteSearch &&
          Array.isArray(list.files),
      );
      const entries = [];
      for (const item of list.files) {
        record(item);
        if (
          typeof item.name !== "string" ||
          !ledger.matches(
            item.name,
            String(item.id) + ":" + String(item.version),
          )
        )
          continue;
        requireValid(
          !ids.has(item.name) &&
            typeof item.id === "string" &&
            /^[\w-]+$/.test(item.id) &&
            item.shared === false &&
            item.ownedByMe === true,
        );
        ids.set(item.name, item.id);
        entries.push({ key: item.name, size: Number(item.size) });
      }
      return entries;
    },
    async remove(name) {
      const id = ids.get(name);
      requireValid(id && /^daily-\d{4}-\d{2}-\d{2}\.nkb$/.test(name));
      const file: unknown = await (
        await request(
          api +
            "/" +
            id +
            "?fields=id,version,name,parents,ownedByMe,shared,trashed",
          { headers },
        )
      ).json();
      record(file);
      requireValid(
        file.id === id &&
          file.name === name &&
          file.ownedByMe === true &&
          file.shared === false &&
          file.trashed === false &&
          Array.isArray(file.parents) &&
          file.parents.includes(folder) &&
          ledger.matches(name, id + ":" + String(file.version)),
      );
      await request(api + "/" + id, { method: "DELETE", headers });
      ids.delete(name);
    },
    async create(name, bytes) {
      requireValid(!ids.has(name) && !ledger.known(name));
      const meta = JSON.stringify({ name, parents: [folder] });
      const out: unknown = await upload(meta, bytes);
      record(out);
      requireValid(
        typeof out.id === "string" &&
          /^[\w-]+$/.test(out.id) &&
          out.shared === false &&
          out.ownedByMe === true,
      );
      requireValid(
        typeof out.version === "string" &&
          /^[1-9]\d*$/.test(out.version) &&
          typeof out.headRevisionId === "string" &&
          out.headRevisionId.length > 0,
      );
      // A new binary may receive a metadata-only version bump after upload.
      // Never re-enroll an existing entry or discover ownership by filename.
      const checksum = createHash("sha256").update(bytes).digest("hex");
      let previous: string | undefined;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt) await new Promise((resolve) => setTimeout(resolve, 1000));
        const file: unknown = await (
          await request(
            api +
              "/" +
              out.id +
              "?fields=id,version,headRevisionId,sha256Checksum,size,name,parents,ownedByMe,shared,trashed",
            { headers },
          )
        ).json();
        record(file);
        requireValid(
          file.id === out.id &&
            file.name === name &&
            file.headRevisionId === out.headRevisionId &&
            file.sha256Checksum === checksum &&
            file.size === String(bytes.length) &&
            file.ownedByMe === true &&
            file.shared === false &&
            file.trashed === false &&
            Array.isArray(file.parents) &&
            file.parents.length === 1 &&
            file.parents[0] === folder &&
            typeof file.version === "string" &&
            /^[1-9]\d*$/.test(file.version) &&
            BigInt(file.version) >= BigInt(previous ?? out.version),
        );
        if (file.version === previous) {
          await ledger.enroll(name, out.id + ":" + file.version);
          ids.set(name, out.id);
          return;
        }
        previous = file.version;
      }
      throw Error("Drive version did not settle");
    },
    async read(name, size) {
      const id = ids.get(name);
      requireValid(id);
      const result = await request(api + "/" + id + "?alt=media", { headers });
      return readDriveBytes(result, size);
    },
  };
}

export async function readDriveBytes(result: Response, size: number) {
  const length = result.headers.get("content-length");
  requireValid(length === null || Number(length) === size);
  const stream = result.body;
  requireValid(stream);
  const bytes = Buffer.alloc(size);
  let offset = 0;
  const reader = stream.getReader();
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      requireValid(part.value.length <= size - offset);
      bytes.set(part.value, offset);
      offset += part.value.length;
    }
    requireValid(offset === size);
    return bytes;
  } finally {
    await reader.cancel();
  }
}
