# Phạm vi PPTMass

PPTMass giúp người phụ trách phụng vụ chuẩn bị bài trình chiếu Thánh lễ bằng tiếng Việt: lấy nội dung từ thư viện, biên tập theo trình tự, lưu dùng lại, chiếu bằng trình duyệt hoặc mang tệp PowerPoint sang máy khác. Sản phẩm là ứng dụng Next.js, không phải tiện ích cài trong PowerPoint.

**Người dùng:** người soạn tạo và lưu bài; người vận hành điều khiển trang trên một hoặc hai màn hình; cộng đoàn chỉ cần xem nội dung chiếu. Đây là vai trò sử dụng, khác với quyền dữ liệu `member`, `moderator`, `admin`.

**Thuật ngữ:** một `Mass` là một bài. Một `MassSection` là mục trong trình tự, có thể sinh nhiều trang. Một `SavedSection` là mẫu có thể tái sử dụng. `EditableSlideItem` là trang có thể sửa. `SlidePreviewItem` là dữ liệu hiển thị. `PresentationDeck` là bộ trang đã biên dịch. Một hàng `slides` lưu một **bài**, không phải một trang.

**Tiêu chí sản phẩm:** văn bản tiếng Việt, thứ tự lời và ngắt dòng không bị mất khi sửa/lưu; giao diện điều khiển không xuất hiện trên màn hình cộng đoàn; người dùng biết khi tải/lưu thất bại; giữ dữ liệu bài cũ và tài nguyên dùng chung. Xem trước, trình chiếu và PPTX cần được so sánh cùng một bài, không coi kết xuất giống từng pixel là kết quả đã kiểm chứng.

Không mặc định có đồng bộ cộng tác nhiều người, tự lưu sau mỗi phím, khôi phục khi mất điện hoặc chia sẻ bài qua liên kết. Đó không phải cam kết của tài liệu này.