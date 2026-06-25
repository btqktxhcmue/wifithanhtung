
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, where, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const WEBHOOK_KEY = "16021986";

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

    // 1. KIỂM TRA WEBHOOK KEY
    const incomingKey = (body.webhookKey || body.webhookkey || body.key || "").toString();
    if (incomingKey !== WEBHOOK_KEY) {
      await logEvent(`Lỗi 401: Sai Webhook Key. Nhận: "${incomingKey}"`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const smsContent = body.text || body.message || rawContent || "";
    
    // 2. PHÂN TÍCH NỘI DUNG GIAO DỊCH
    // Trích xuất số tiền GD
    const amountMatch = smsContent.match(/(?:Số ti[êề]n GD|Số tiền|GD|Amount):?\s*[\+\-]?\s*([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    // Trích xuất nội dung (Lấy chính xác phần USERNAME)
    // Regex linh hoạt cho nội dung: Dừng lại ngay khi gặp "Mã giao dịch" hoặc "Ma giao dich" hoặc "Mă giao dịch"
    const contentMatch = smsContent.match(/(?:Nội dung giao dịch|Nội dung|ND|ND:|GD):?\s*(.+?)(?=\s*(?:M[ãaă]\s*giao\s*d[ịi]ch|Ma giao dich|Ma GD|[\r\n]|$))/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    
    // Tách lấy Username sau dấu gạch dưới (Ví dụ: LONG NHI WIFI_vvvv -> lấy vvvv)
    let usernamePart = "";
    if (fullContent.includes('_')) {
      usernamePart = fullContent.split('_').pop()?.trim().split(' ')[0] || "";
    } else {
      usernamePart = fullContent.split(' ').pop()?.trim() || "";
    }

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi dữ liệu: Không trích xuất được số tiền (${amountNum}) hoặc username (${usernamePart}) từ nội dung: "${smsContent}"`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    await logEvent(`Đã trích xuất: User: ${usernamePart}, Tiền: ${amountNum.toLocaleString()}đ`, 'info');

    // 3. TÌM GIAO DỊCH PENDING
    // Tìm kiếm xuyên suốt các tài khoản admin thông qua Collection Group
    const txGroupQuery = query(
      collectionGroup(db, 'transactions'), 
      where('status', '==', 'pending'), 
      where('amount', '==', amountNum.toString())
    );
    
    const snapshot = await getDocs(txGroupQuery);
    
    // So khớp chính xác Username (không phân biệt hoa thường)
    const targetTxDoc = snapshot.docs.find(d => {
      const dbUser = (d.data().username || "").toString().toLowerCase().trim();
      const extractedUser = usernamePart.toLowerCase().trim();
      return dbUser === extractedUser;
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy GD PENDING khớp với User: ${usernamePart}, Tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found in database' });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 4. KÍCH HOẠT MIKROTIK
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi hệ thống: Thiếu cấu hình Router hoặc Gói cước của Admin (ID: ${actualAdminId})`, 'error');
      return NextResponse.json({ success: false, message: 'Config missing' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // Tính toán ngày hết hạn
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
      await logEvent(`Lỗi kết nối Router: ${mtResult.message}`, 'error');
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 5. CẬP NHẬT TRẠNG THÁI GIAO DỊCH VÀ NGƯỜI DÙNG TRÊN CLOUD
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Kích hoạt thành công: Hạn dùng ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', actualAdminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp()
    }, { merge: true });

    await logEvent(`[XÁC NHẬN] Kích hoạt thành công: ${txData.username}. Hết hạn: ${expiryStr}`, 'success');
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
