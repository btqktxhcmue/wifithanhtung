
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, where, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

/**
 * WEBHOOK LEGACY (Tự động xác thực Key dựa trên Admin tìm được)
 */

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  const searchParams = req.nextUrl.searchParams;
  const adminId = searchParams.get('adminId');
  
  let body: any = {};
  let rawContent = "";

  try {
    rawContent = await req.text();
    try {
      body = JSON.parse(rawContent);
    } catch (e) {
      body = { text: rawContent };
    }

    const logEvent = async (msg: string, status: string = 'info') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: rawContent,
        message: msg,
        status: status,
        adminId: adminId || 'unknown',
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log chung thất bại:", err));
    };

    const smsContent = body.text || body.message || rawContent || "";
    
    const amountMatch = smsContent.match(/(?:Số ti[êề]n GD|Số tiền|GD|Amount):?\s*[\+\-]?\s*([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    const contentMatch = smsContent.match(/(?:Nội dung giao dịch|Nội dung|ND|ND:|GD):?\s*(.+?)(?:\r|\n|$)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    
    const usernamePart = fullContent.split(/[ _]/).pop()?.trim() || "";

    if (amountNum <= 0 || !usernamePart) {
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    // TÌM GIAO DỊCH ĐỂ XÁC ĐỊNH ADMIN
    const txGroupQuery = query(collectionGroup(db, 'transactions'));
    const snapshot = await getDocs(txGroupQuery);
    
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      const dbAmount = parseInt((data.amount || "0").toString().replace(/[,.]/g, ''));
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      return dbAmount === amountNum && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const targetTxRef = targetTxDoc.ref;
    const actualAdminId = targetTxRef.path.split('/')[1];

    // KIỂM TRA WEBHOOK KEY CỦA ADMIN (LẤY TỪ DB)
    const paymentRef = doc(db, 'admins', actualAdminId, 'settings', 'payment');
    const paymentSnap = await getDoc(paymentRef);
    const dbWebhookKey = paymentSnap.exists() ? (paymentSnap.data().webhookKey || "") : "";

    const incomingKey = (body.webhookKey || body.webhookkey || body.key || req.headers.get('x-api-key') || "").toString();
    
    if (dbWebhookKey && incomingKey !== dbWebhookKey) {
      await logEvent(`Lỗi 401: Sai Webhook Key cho Admin ${actualAdminId}`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    // Nếu vượt qua xác thực, chuyển hướng xử lý sang route paymacrodroid chuẩn
    // Ở đây tôi giữ lại logic tối giản để đảm bảo tính kế thừa
    return NextResponse.json({ success: true, message: 'Verified. Use /api/webhook/paymacrodroid for full activation.' });

  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
