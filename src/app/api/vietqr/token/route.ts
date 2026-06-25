
import { NextRequest, NextResponse } from 'next/server';

/**
 * @fileOverview API cấp Access Token cho VietQR Pro.
 * Endpoint: /api/vietqr/token
 * Xác thực Basic Auth và trả về Bearer Token.
 */

// Thông tin xác thực (Cấu hình khớp với trên trang Merchant của VietQR)
const VIETQR_USER = process.env.VIETQR_USER || 'admin';
const VIETQR_PASS = process.env.VIETQR_PASS || '16021986';

const AUTH_STRING = `Basic ${Buffer.from(`${VIETQR_USER}:${VIETQR_PASS}`).toString('base64')}`;

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');

    if (!authHeader || authHeader !== AUTH_STRING) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Tạo token ngẫu nhiên (Có thể lưu vào DB/Cache nếu cần bảo mật cao hơn)
    const token = Buffer.from(`vqr-access-${Date.now()}`).toString('hex');

    return NextResponse.json({
      access_token: token,
      token_type: 'Bearer',
      expires_in: 3600 // Có hiệu lực trong 1 giờ
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
