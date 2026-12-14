// Stable synthetic corpus v1. Identifiers, keys and encryption randomness stay fresh.
export function chapter(bytes:number,index:number) {
  const lines=["Mưa nhẹ rơi trên mái ngói.\n","— Cậu còn nhớ chiếc thuyền ấy không?\r\n",
    "Ánh đèn dần tắt… 🌙\n","Một buổi sáng, Hà mở thư và mỉm cười.\n",
    "Gió lùa qua cửa sổ, mang theo hương cốm mới.\n\n"];
  let block="Chương "+(index+1)+"\n";
  let seed=index+1;
  for(let i=0;i<128;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    block+=lines[seed%lines.length];
  }
  const width=Buffer.byteLength(block);
  let text=block.repeat(Math.floor(bytes/width));
  let remaining=bytes%width;
  for(const character of block) {
    const length=Buffer.byteLength(character);
    if(length>remaining) break;
    text+=character;
    remaining-=length;
  }
  return text+".".repeat(remaining);
}
