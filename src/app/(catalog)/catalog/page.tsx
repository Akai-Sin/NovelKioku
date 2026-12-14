import { MemberBooks } from "../member-books";
import { Destination } from "../destination";
export default function Catalog() {
  return (
    <>
      <Destination href="/" className="back">
        ← Trang chủ
      </Destination>
      <div className="line">
        <h1>Truyện đã đăng</h1>
      </div>
      <MemberBooks />
    </>
  );
}
