// Public, invented samples only. Identifiers are independent of shelf order.
export const books = [
  {
    id: "1001",
    art: 0,
    discovery: { writer: "", genres: [], status: "Hoàn thành" },
    title: "Sau cơn mưa",
    summary:
      "Một chiều mưa, tôi trở về căn nhà bên hồ và tìm thấy chiếc lá mình đã ép từ mùa hạ trước.",
    chapters: [
      [
        "Hiên nhà",
        "Mưa đã tạnh. Từ mái hiên, những giọt nước cuối cùng rơi xuống mặt sân. Phía bên kia hồ, những ngọn đèn đã bắt đầu sáng.",
        "Gió đưa mùi cỏ ướt qua khung cửa sổ. Trong khoảnh khắc ấy, cả căn nhà dường như cũng đang lắng nghe.",
      ],
      [
        "Một tách trà",
        "Tôi đặt tách trà lên bậu cửa. Trên mặt nước phẳng lặng, vầng trăng như một trang giấy mỏng, khẽ rung theo từng nhịp gió.",
        "Một chiếc lá khô rơi ra từ giữa hai trang sách. Tôi chợt nhớ buổi chiều mình đặt nó vào đó, khi mùa mưa còn chưa kịp đến.",
      ],
    ],
  },
  {
    id: "1002",
    art: 1,
    discovery: { writer: "", genres: [], status: "Hoàn thành" },
    title: "Ánh đèn bên cửa sổ",
    summary:
      "Mỗi tối, một ô cửa phía bên kia con ngõ lại sáng lên theo một nhịp khác nhau.",
    chapters: [
      [
        "Tầng ba",
        "Tôi đếm được ba lần đèn tắt trước khi chuyến xe cuối rời bến.",
        "Bên kia ngõ, ai đó vừa kéo rèm.",
      ],
      [
        "Tín hiệu",
        "Tối nay tôi bật chiếc đèn bàn lên rồi tắt đi ba lần.",
        "Một bàn tay đưa lên sau lớp kính mờ. Tôi vẫy lại.",
      ],
    ],
  },
  {
    id: "1003",
    art: 2,
    discovery: { writer: "", genres: [], status: "Hoàn thành" },
    title: "Mùa hạ năm ấy",
    summary: "Một chuyến đò sớm và lời hẹn trở về vào ngày phượng nở.",
    chapters: [
      [
        "Bến cũ",
        "“Ngày mai mình đi sớm nhé?”",
        "Tôi gật đầu. Mùa hạ năm ấy, chúng tôi vẫn thường men theo lối nhỏ ra bến thuyền.",
      ],
      [
        "Cánh phượng",
        "Chuyến đò vừa cập bến. Một cánh phượng rơi trên vai áo.",
        "Cậu đứng đó, tay vẫn cầm hai tấm vé.",
      ],
    ],
  },
  {
    id: "1004",
    art: 3,
    discovery: { writer: "", genres: [], status: "Hoàn thành" },
    title: "Gió qua miền nhớ",
    summary: "Lá thư gửi từ miền núi mang theo âm thanh của một cánh rừng.",
    chapters: [
      [
        "Phong thư",
        "Một nhánh thông rơi xuống khi tôi mở phong thư.",
        "Trên giấy chỉ có một dòng chữ nhỏ. “Cậu còn nhớ lối về không?”",
      ],
      [
        "Đồi thông",
        "Gió chạy qua ngọn thông, làm rơi những hạt nước mát lạnh.",
        "Con đường mòn vẫn còn đây, ngay bên dưới chân tôi.",
      ],
    ],
  },
  {
    id: "1005",
    art: 4,
    discovery: { writer: "", genres: [], status: "Hoàn thành" },
    title: "Bên kia chân trời",
    summary:
      "Trên cầu thang dẫn lên đài quan sát, hai chị em cùng tìm một vì sao.",
    chapters: [
      [
        "Bậc thang",
        "Em đếm thầm từng bậc. Đến bậc thứ ba mươi thì trời tối hẳn.",
        "Chị đã mở sẵn cánh cửa trên cùng.",
      ],
      [
        "Vệt sáng",
        "Một vệt sáng vắt ngang nền trời.",
        "Chị nhắm mắt. Em cũng vội ước một điều.",
      ],
    ],
  },
  {
    id: "1006",
    art: 5,
    discovery: { writer: "", genres: [], status: "Hoàn thành" },
    title: "Đêm trên sông",
    summary: "Một người lái đò đón vị khách cuối cùng dưới chân ngọn hải đăng.",
    chapters: [
      [
        "Bến vắng",
        "Tôi vừa buộc dây thì có tiếng gọi từ bờ đá.",
        "Vị khách ôm trong lòng một chiếc hộp gỗ.",
      ],
      [
        "Khúc hát",
        "Giữa sông, chiếc hộp bỗng ngân lên một điệu nhạc cũ.",
        "Tôi buông mái chèo, để con thuyền trôi chầm chậm theo tiếng hát.",
      ],
    ],
  },
] as const;
export type Book = (typeof books)[number];
export function searchKey(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("đ", "d");
}
