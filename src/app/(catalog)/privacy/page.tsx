import Link from "next/link";

import { PageMeta } from "../page-meta";

export default function Privacy() {
  return (
    <article>
      <PageMeta
        path="/privacy"
        title="Quyền riêng tư"
        description="Cách NovelKioku xử lý dữ liệu tài khoản, lịch sử đọc và bản sao lưu."
      />
      <Link className="back" href="/">
        ← Trang chủ
      </Link>
      <h1>Chính sách quyền riêng tư</h1>
      <p>
        Bạn có thể đọc truyện công khai trên NovelKioku mà không cần đăng nhập.
        Khi đọc với tư cách khách, vị trí đọc và cỡ chữ được lưu trong trình
        duyệt của bạn.
      </p>
      <h2>Khi bạn đăng nhập</h2>
      <p>
        NovelKioku dùng cookie để duy trì phiên và ghi nhận trình duyệt, thiết
        bị cùng thời điểm hoạt động để bạn quản lý các phiên đăng nhập. Tài
        khoản lưu hồ sơ, thư viện, mục yêu thích, bộ sưu tập, thông báo, lịch sử
        đọc và tùy chọn đọc để đồng bộ giữa các thiết bị.
      </p>
      <h2>Tài khoản Google và email</h2>
      <p>
        Nếu bạn liên kết Google, NovelKioku dùng mã định danh tài khoản để xác
        thực và địa chỉ email để hiển thị trong hồ sơ. Địa chỉ email được lưu
        dưới dạng mã hóa. Đăng nhập không yêu cầu quyền đọc Gmail hay Google
        Drive của bạn.
      </p>
      <p>
        Khi bạn yêu cầu xác minh hoặc khôi phục bằng email, Resend nhận địa chỉ
        và nội dung thư để gửi cho bạn. Đừng chia sẻ mã hoặc liên kết khôi phục.
      </p>
      <h2>Lưu trữ và sao lưu</h2>
      <p>
        NovelKioku sử dụng Vercel để phục vụ trang web, Supabase để xác thực và
        lưu dữ liệu, Cloudflare R2 để lưu truyện và bản sao. Chỉ truyện đã được
        đăng công khai mới hiển thị cho khách.
      </p>
      <p>
        Bản sao phục hồi chứa dữ liệu ứng dụng và truyện đã mã hóa. Chỉ quản trị
        viên cấp quyền cho công cụ sao lưu tạo và kiểm tra tệp trên Google Drive
        riêng của mình. Công cụ dùng quyền drive.file cho các tệp do công cụ tạo
        hoặc được chia sẻ với công cụ.
      </p>
      <h2>Quyền kiểm soát của bạn</h2>
      <p>
        Bạn có thể xóa lịch sử đọc, quản lý phiên, gỡ liên kết Google hoặc email
        khôi phục trong tài khoản và thu hồi quyền tại{" "}
        <a href="https://myaccount.google.com/connections">
          trang kết nối Google
        </a>
        . Bạn có thể xóa dữ liệu khách trong cài đặt trình duyệt.
      </p>
      <p>
        Dữ liệu tài khoản được giữ để cung cấp dịch vụ. Thao tác xóa trên trang
        không tự xóa các bản sao lưu đã tạo. Các bản này được giữ riêng cho đến
        khi quản trị viên duyệt việc xóa và cần đối chiếu những thay đổi trước
        khi phục hồi.
      </p>
      <p>
        Nếu cần hỗ trợ về dữ liệu Google hoặc yêu cầu xóa dữ liệu, hãy liên hệ
        quản trị viên NovelKioku qua địa chỉ hỗ trợ trên màn hình cấp quyền
        Google. Không gửi mật khẩu hoặc mã xác thực.
      </p>
    </article>
  );
}
