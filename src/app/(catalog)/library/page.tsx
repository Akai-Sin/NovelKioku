import { Shelves } from "../shelves";
import { books } from "../books";
import { Destination } from "../destination";
export default function Library() {
  return (
    <>
      <Destination className="back" href="/">
        ← Trang chủ
      </Destination>
      <div className="line">
        <h1>Thư viện</h1>
        <small>{books.length} truyện mẫu</small>
      </div>
      <Shelves />
    </>
  );
}
