'use server';

/**
 * @fileOverview Các hành động phía máy chủ để tương tác với MikroTik RouterOS v7.
 * Sử dụng Server Actions để tránh lỗi CORS khi gọi API từ trình duyệt.
 */

export async function testMikroTikConnection(config: {
  host: string;
  port: string;
  username: string;
  password: string;
  connectionType: string;
}) {
  const { host, port, username, password, connectionType } = config;

  if (connectionType !== 'rest') {
    return { 
      success: false, 
      message: "Hiện tại hệ thống ưu tiên hỗ trợ REST API cho RouterOS v7 qua cổng 443/80." 
    };
  }

  // RouterOS v7 REST API endpoint để kiểm tra thông tin hệ thống
  const protocol = port === '443' ? 'https' : 'http';
  const url = `${protocol}://${host}:${port}/rest/system/identity`;

  try {
    // Tạo header Authorization Basic
    const authHeader = 'Basic ' + Buffer.from(`${username}:${password}`).toString('base64');

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': authHeader,
        'Content-Type': 'application/json',
      },
      // Trong môi trường thực tế với self-signed cert, bạn có thể cần cấu hình httpsAgent
      // Ở đây sử dụng fetch tiêu chuẩn của Next.js
      cache: 'no-store',
      signal: AbortSignal.timeout(5000), // Timeout sau 5 giây
    });

    if (response.ok) {
      const data = await response.json();
      return { 
        success: true, 
        message: `Kết nối thành công! Tên Router: ${data.name || 'MikroTik'}` 
      };
    } else {
      const errorText = await response.text();
      return { 
        success: false, 
        message: `Router phản hồi lỗi (${response.status}): ${errorText || response.statusText}` 
      };
    }
  } catch (error: any) {
    console.error('MikroTik Connection Error:', error);
    
    // Xử lý các lỗi kết nối phổ biến
    if (error.name === 'AbortError') {
      return { success: false, message: "Yêu cầu quá hạn (Timeout). Vui lòng kiểm tra địa chỉ IP và Port." };
    }
    
    return { 
      success: false, 
      message: `Không thể kết nối tới router: ${error.message}. Đảm bảo bạn đã bật REST API trong /ip/service.` 
    };
  }
}
