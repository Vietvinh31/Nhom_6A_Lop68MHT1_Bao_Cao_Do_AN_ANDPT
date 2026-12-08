# Định dạng báo cáo Security Assessment

POST `/api/v1/admin/security/assessment/import`; cookie phiên Admin hợp lệ + Origin hợp lệ + CSRF. JSON ≤250 KB khi nhập UI, ≤256 KB tại API; tối đa 500 results và 100 findings. Không gọi URL do file cung cấp.

```json
{
  "title": "Tên đợt kiểm thử thực tế",
  "tool": "Integration",
  "scope": "COMNGON_LOCAL",
  "executedAt": "2026-11-27T00:00:00.000Z",
  "results": [
    {
      "key": "stable.case.identifier",
      "title": "Tên kiểm tra",
      "module": "DRM",
      "status": "SKIPPED",
      "evidence": "Mẫu cấu trúc, chưa chạy; thay bằng bằng chứng thực trước khi nhập."
    }
  ],
  "vulnerabilities": []
}
```

Đây là mẫu **chưa chạy**, không được coi là báo cáo đạt.

- Tool: Jest, Playwright, Integration, Dependency Audit, OWASP ZAP, Burp Suite, Postman, Manual.
- Module: IAM, DRM, MEDIA, ACCESS, UPLOAD, WEB, DEPENDENCY, TRACING.
- Result: PASS, FAIL, SKIPPED. Thời gian tương lai bị từ chối.
- Finding: `{title,module,severity,description,evidence,remediation}`; severity CRITICAL/HIGH/MEDIUM/LOW.
- Cập nhật finding: POST `/admin/security/vulnerabilities/:id` với `{status,remediation,retestResultId?}`. FIXED cần PASS mới hơn báo cáo phát hiện, cùng module, khắc phục không rỗng.

API chỉ lưu các field whitelist. Bộ lọc thay password/token/cookie/secret phổ biến, email, IPv4, chuỗi hex dài và activation code. Đây không phải DLP tổng quát: phải rà soát thủ công dữ liệu nhạy cảm, JWT không có nhãn, token có định dạng khác hoặc nội dung cá nhân trước khi nhập. Không đưa request/response license thật vào evidence.

CLI `scripts/import-security-report.ts` tạo JSON chuẩn từ integration, Playwright, Jest, npm audit và ZAP. Adapter chỉ giữ summary, không raw HTTP body. Module suy ra từ tên test là gợi ý, nên rà soát trước khi nhập. Bỏ `--import` để chỉ tạo file kiểm tra trước.

Report digest được tính từ dữ liệu chuẩn đã lọc. Hai báo cáo hoàn toàn trùng bị chặn; khác tiêu đề vẫn có thể nhập nhưng không tăng số case nếu key đã tồn tại. Báo cáo là bằng chứng do Admin nhập, không chữ ký chứng nhận scanner.
