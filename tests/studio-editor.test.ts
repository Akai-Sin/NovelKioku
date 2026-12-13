import assert from "node:assert/strict";
import test from "node:test";
import {applyEdit,displayText} from "../src/modules/studio/editor.ts";
import {boundedChapterByteLength} from "../src/shared/revision-values.ts";

test("editor keeps mixed endings outside each changed span and restores exact baseline on undo",()=>{
  const initial="\ufeffMột\r\na\u0306\u0301\r🌙\n";
  const visible=displayText(initial);
  assert.equal(applyEdit(initial,visible,initial),initial);
  const changed=applyEdit(initial,visible.replace("a","b\nc"),initial);
  assert.equal(changed,"\ufeffMột\r\nb\nc\u0306\u0301\r🌙\n");
  assert.equal(applyEdit(changed,visible,initial),initial);
  assert.equal(applyEdit(initial,"",initial),"");
  assert.equal(applyEdit(initial,visible+"x",initial),initial+"x");
  assert.equal(applyEdit(initial,"x"+visible,initial),"x"+initial);
});

test("editor applies the UTF-8 limit to exact serialized text including hidden carriage returns",()=>{
  const max="🌙\r\n"+"a".repeat(2097152-6);
  assert.equal(boundedChapterByteLength(max),2097152);
  const more=applyEdit(max,displayText(max)+"x",max);
  assert.equal(boundedChapterByteLength(displayText(more)),2097152);
  assert.equal(boundedChapterByteLength(more),null);
  assert.equal(boundedChapterByteLength(applyEdit("","\udfff","")),null);
});