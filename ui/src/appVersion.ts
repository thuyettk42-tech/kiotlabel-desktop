/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Số phiên bản đầy đủ (x.y.z) của KiotLabel, hiện ở huy hiệu trên đầu trang và ở chân bảng thiết kế.
 * Giữ ĐỒNG BỘ với bản desktop (kiotlabel-desktop: launcher/AppInfo.cs, KiotLabel.csproj, app.manifest, server/server.mjs); `x.y` phải
 * trùng `<title>KiotLabel Vx.y` của index.html (scripts/check-release.mjs của repo offline kiểm điều này). Đổi số khi phát hành.
 */
export const APP_VERSION = '3.6.17';
