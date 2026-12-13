import { MAX_SEARCH_RESPONSE_BYTES, parseSearchPage, type SearchQuery } from "../../modules/search/contracts.ts";

export function decodeSearch(rows:unknown,q:SearchQuery,owner:string) {
  if (!Array.isArray(rows) || rows.length!==1 || !Array.isArray(rows[0]) || rows[0].length!==1)
    throw new Error("SEARCH_FRAME");
  const bytes:unknown=rows[0][0];
  if (!Buffer.isBuffer(bytes) || bytes.length>MAX_SEARCH_RESPONSE_BYTES) throw new Error("SEARCH_FRAME");
  try {
    const data:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes));
    return {value:parseSearchPage(data,q,owner),bytes:bytes.length};
  } catch { throw new Error("SEARCH_FRAME"); }
}
