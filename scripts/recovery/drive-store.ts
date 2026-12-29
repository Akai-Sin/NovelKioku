import { Buffer } from "node:buffer";
import { record, requireValid } from "./hosted-schema.ts";
import type { CopyStore } from "./replicate.ts";
async function request(url: string, options: RequestInit) {
  const result = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(25000),
  });
  if (!result.ok) throw Error("provider " + result.status);
  return result;
}
export async function driveStore(config: unknown): Promise<CopyStore> {
  record(config);
  const { client_id, client_secret, refresh_token, folder } = config;
  requireValid(
    typeof folder === "string" &&
      /^[\w-]{10,100}$/.test(folder) &&
      typeof client_id === "string" &&
      typeof client_secret === "string" &&
      typeof refresh_token === "string",
  );
  const response = await request("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id,
      client_secret,
      refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const access: unknown = await response.json();
  record(access);
  requireValid(
    typeof access.access_token === "string" &&
      access.scope === "https://www.googleapis.com/auth/drive.file",
  );
  const headers = { Authorization: "Bearer " + access.access_token };
  const api = "https://www.googleapis.com/drive/v3/files";
  const ids = new Map<string, string>();
  return {
    async list() {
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
          "nextPageToken,incompleteSearch,files(id,name,size,shared,ownedByMe)",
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
        if (typeof item.name !== "string" || !item.name.startsWith("daily-"))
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
    async create(name, bytes) {
      requireValid(!ids.has(name));
      const boundary = crypto.randomUUID();
      const meta = JSON.stringify({ name, parents: [folder] });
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
      const out: unknown = await (
        await request(
          "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,shared,ownedByMe",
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
      record(out);
      requireValid(
        typeof out.id === "string" &&
          /^[\w-]+$/.test(out.id) &&
          out.shared === false &&
          out.ownedByMe === true,
      );
      ids.set(name, out.id);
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
