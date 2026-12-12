import "server-only";
import type { Sql } from "postgres";
import type {
  ChapterMetadataPort,
  PublishRequest,
} from "../../modules/storage/contracts.ts";
import {
  isRevisionId,
  isRevisionRef,
} from "../../modules/storage/revision-validation.ts";
import type { Database } from "./database.types.ts";
import { head, publication } from "./validation.ts";

type Args = Database["novelkioku_private"]["Functions"]["publication"]["Args"];
type Call = Pick<Args, "chapter"> &
  (
    | { operation: "head" }
    | { operation: "finish"; request_key: string }
    | { operation: "reserve"; request_key: string; request: PublishRequest }
  );

function key(value: string): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(value))
    throw new Error("INVALID_REQUEST_ID");
  return value;
}

// Called only by the authenticated server composition. Never expose this pool to a caller.
export function metadata(sql: Sql, owner: string): ChapterMetadataPort {
  async function execute<T>(
    actor: string,
    call: Call,
    parse: (result: unknown) => T,
  ): Promise<T> {
    if (actor !== owner || !isRevisionId(owner) || !isRevisionId(call.chapter))
      throw new Error("ACCESS_DENIED");
    const request = call.operation === "reserve" ? call.request : undefined;
    const args: Required<{ [K in keyof Args]: Args[K] | null }> = {
      operation: call.operation,
      chapter: call.chapter,
      request_key: call.operation === "head" ? null : key(call.request_key),
      base: request?.expected ?? null,
      digest: request?.revision.sha256 ?? null,
      bytes: request?.revision.byteLength ?? null,
      media_type: request?.revision.format ?? null,
    };
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await sql.begin(
          "isolation level read committed",
          async (tx) => {
            await tx`set local statement_timeout = '4s'`;
            await tx`set local idle_in_transaction_session_timeout = '5s'`;
            await tx`set local role nk_publisher`;
            const context =
              await tx`select session_user as login, current_user as role,
            set_config('novelkioku.verified_owner', ${owner}, true) as owner`;
            if (
              context.length !== 1 ||
              context[0]?.login !== "nk_server" ||
              context[0]?.role !== "nk_publisher" ||
              context[0]?.owner !== owner
            )
              throw new Error("ACCESS_DENIED");
            const rows = await tx`select novelkioku_private.publication(
            ${args.operation}::text, ${args.chapter}::uuid, ${args.request_key}::text,
            ${args.base}::uuid, ${args.digest}::text, ${args.bytes}::integer, ${args.media_type}::text) as value`;
            if (rows.length !== 1 || !rows[0])
              throw new Error("INVALID_STORAGE_METADATA");
            return { value: parse(rows[0].value) };
          },
        );
        return result.value;
      } catch (error) {
        if (error instanceof Error && "code" in error) {
          if (attempt < 2 && (error.code === "40001" || error.code === "40P01"))
            continue;
          if (
            error.code === "P0001" &&
            [
              "CHAPTER_NOT_FOUND",
              "REQUEST_NOT_FOUND",
              "IDEMPOTENCY_MISMATCH",
              "REVISION_CONFLICT",
            ].includes(error.message)
          )
            throw new Error(error.message);
        }
        throw new Error("METADATA_UNAVAILABLE");
      }
    }
  }

  return {
    getHead: (actor, chapter) =>
      execute(actor, { operation: "head", chapter }, (value) =>
        head(value, owner, chapter),
      ),
    async reservePublish(actor, chapter, request) {
      if (
        request.state !== "pending" ||
        !isRevisionRef(request.revision) ||
        !(request.expected === null || isRevisionId(request.expected))
      )
        throw new Error("INVALID_STORAGE_METADATA");
      const snapshot = { ...request, revision: { ...request.revision } };
      return execute(
        actor,
        {
          operation: "reserve",
          chapter,
          request_key: snapshot.requestId,
          request: snapshot,
        },
        (value) => publication(value, snapshot.requestId, snapshot),
      );
    },
    finishPublish: (actor, chapter, requestId) =>
      execute(
        actor,
        { operation: "finish", chapter, request_key: requestId },
        (value) => publication(value, requestId),
      ),
  };
}
