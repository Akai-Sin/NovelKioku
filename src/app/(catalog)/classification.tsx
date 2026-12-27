import { uniqueGenres, genreKey, statuses, type Discovery } from "@/lib/story";

export function Classification({
  value,
  change,
}: {
  value: Discovery;
  change: (next: Discovery) => void;
}) {
  const genres = uniqueGenres(value.genres);
  return (
    <div className="classification">
      <div className="book-fields">
        <label>
          Tác giả
          <input
            maxLength={120}
            value={value.writer}
            onChange={(e) => change({ ...value, writer: e.target.value })}
          />
        </label>
        <label>
          Trạng thái truyện
          <select
            value={value.status}
            onChange={(e) => change({ ...value, status: e.target.value })}
          >
            <option value="">Chưa cập nhật</option>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Thể loại
        <input
          maxLength={480}
          placeholder="Nhập các thể loại, cách nhau bằng dấu phẩy"
          value={value.genres.join(",")}
          onChange={(e) =>
            change({ ...value, genres: e.target.value.split(",") })
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              change({ ...value, genres: [...genres, ""] });
            }
          }}
        />
      </label>
      <div className="genre-options">
        {genres.map((genre) => (
          <button
            type="button"
            key={genre}
            aria-label={"Bỏ thể loại " + genre}
            onClick={() =>
              change({
                ...value,
                genres: value.genres.filter(
                  (g) => genreKey(g) !== genreKey(genre),
                ),
              })
            }
          >
            {genre} ×
          </button>
        ))}
      </div>
    </div>
  );
}

export function StoryInfo({
  value,
}: {
  value?:
    { writer: string; status: string; genres: readonly string[] } | undefined;
}) {
  return (
    <div className="story-info">
      {value?.genres.map((g) => (
        <span key={g}>{g}</span>
      ))}
      {value?.writer && (
        <div>
          <b>Tác giả:</b> {value.writer}
        </div>
      )}
      <div>
        <b>Tình trạng:</b> {value?.status || "Chưa cập nhật"}
      </div>
    </div>
  );
}
