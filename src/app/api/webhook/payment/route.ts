
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, where, getDocs, getDoc, updateDoc, Timestamp, limit } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const WEBHOOK_KEY = "16021986";

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  const searchParams = req.nextUrl.searchParams;
  
  // Lấy adminId từ URL. Đây là bắt buộc để hệ thống biết ghi log cho ai.
  const adminId = searchParams.get('adminId');
  
  let body: any = {};
  let rawContent = "";

  try {
    // 1. Đọc dữ liệu thô ngay lập tức
    rawContent = await req.text();
    
    try {
      body = JSON.parse(rawContent);
    } catch (e) {
      // Nếu MacroDroid gửi text/plain thay vì application/json
      body = { text: rawContent };
    }

    // Hàm ghi log cục bộ
    const logEvent = async (msg: string, status: string = 'info') => {
      if (adminId) {
        // Ghi log vào sub-collection của admin cụ thể
        const logRef = doc(collection(db, 'admins', adminId, 'webhook_logs'));
        await setDoc(logRef, {
          rawBody: rawContent,
          message: msg,
          status: status,
          createdAt: serverTimestamp()
        }).catch(err => console.error("Ghi Log thất bại:", err));
      } else {
        console.warn("Webhook nhận yêu cầu nhưng thiếu adminId trong URL. Không thể ghi log vào Dashboard.");
      }
    };

    // GHI LOG NGAY LẬP TỨC để bắt được dữ liệu thô
    await logEvent(`[BẮT ĐẦU] Nhận yêu cầu từ Webhook`, 'info');

    // 2. KIỂM TRA WEBHOOK KEY (Lỗi 401)
    const incomingKey = (body.webhookKey || body.webhookkey || body.key || "").toString();
    if (incomingKey !== WEBHOOK_KEY) {
      await logEvent(`Lỗi 401: Webhook Key không khớp. Nhận được: "${incomingKey}". Yêu cầu: "${WEBHOOK_KEY}"`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    if (!adminId) {
      return NextResponse.json({ success: false, message: 'Missing adminId in URL' }, { status: 400 });
    }

    const smsContent = body.text || body.message || rawContent || "";
    
    // 3. PHÂN TÍCH NỘI DUNG
    const amountMatch = smsContent.match(/(?:\+|Số tiền GD:?\s*\+?)([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    const contentMatch = smsContent.match(/(?:Nội dung|ND|GD|Noidung|ND:):?\s*([a-zA-Z0-9_-]+)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    const usernamePart = fullContent.includes('_') ? fullContent.split('_').pop() : fullContent;

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Phân tích thất bại: Không tìm thấy số tiền hoặc username trong: "${smsContent}"`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    // 4. TÌM GIAO DỊCH PENDING
    const txRef = collection(db, 'admins', adminId, 'transactions');
    const txQuery = query(txRef, where('status', '==', 'pending'), where('amount', '==', amountNum.toString()));
    const snapshot = await getDocs(txQuery);
    
    const targetTxDoc = snapshot.docs.find(d => (d.data().username || "").toLowerCase() === usernamePart.toLowerCase());

    if (!targetTxDoc) {
      await logEvent(`Không tìm thấy GD PENDING cho User: ${usernamePart}, Tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();

    // 5. KÍCH HOẠT MIKROTIK
    const routerSnap = await getDoc(doc(db, 'admins', adminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', adminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent('Lỗi: Thiếu cấu hình Router hoặc Gói cước trong Database.', 'error');
      return NextResponse.json({ success: false, message: 'Config missing' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    const calculateExpiry = (duration: string, monthsStr: string) => {
      const base = new Date();
      const val = parseInt(duration) || 30;
      const m = parseInt(monthsStr) || 1;
      const d = duration.toLowerCase();
      if (d.includes('giờ') || d.includes('hour')) return addHours(base, val * m);
      if (d.includes('ngày') || d.includes('day')) return addDays(base, val * m);
      return addMonths(base, m);
    };

    const expiryDate = calculateExpiry(planConfig.duration, txData.months || "1");
    const expiryStr = format(expiryDate, 'yyyy-MM-dd HH:mm:ss');

    const mtAuth = {
      host: routerConfig.host, port: routerConfig.port,
      username: routerConfig.username, password: routerConfig.password
    };

    let mtResult;
    if (txData.isRenewal) {
      mtResult = await upsertMikroTikUser(mtAuth, {
        name: txData.username, password: txData.password,
        profile: planConfig.mikrotikProfile, comment: expiryStr, disabled: 'false'
      }, true); 
    } else {
      mtResult = await createMikroTikUser({
        ...mtAuth,
        hotspotUser: txData.username, hotspotPass: txData.password,
        profile: planConfig.mikrotikProfile, comment: expiryStr
      });
    }

    if (!mtResult.success) {
      await logEvent(`Lỗi MikroTik: ${mtResult.message}`, 'error');
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 6. HOÀN TẤT
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Thành công: Hạn dùng ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp()
    }, { merge: true });

    await logEvent(`Kích hoạt thành công cho ${txData.username}. Hết hạn: ${expiryStr}`, 'success');
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Critical Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
