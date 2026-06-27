
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';

/**
 * WEBHOOK CHO SEPAY (Xác thực Key từ Firestore)
 */

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  
  let body: any = {};
  let rawContent = "";

  try {
    rawContent = await req.text();
    try {
      body = JSON.parse(rawContent);
    } catch (e) {
      body = { text: rawContent };
    }

    const logEvent = async (msg: string, status: string = 'info', adminId: string = 'sepay_system') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: rawContent,
        message: `[SePay] ${msg}`,
        status: status,
        adminId: adminId,
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log SePay thất bại:", err));
    };

    if (body.transferType !== "in") {
      await logEvent(`Bỏ qua giao dịch loại: ${body.transferType}`, 'info');
      return NextResponse.json({ success: true });
    }

    const amountNum = parseInt(body.transferAmount?.toString() || "0");
    const content = (body.content || "").toString().trim();
    
    // 1. TRÍCH XUẤT USERNAME
    const contentParts = content.split(/[ _]/);
    const usernamePart = contentParts.pop()?.trim() || "";

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi: Không bóc tách được số tiền hoặc username từ ND: "${content}"`, 'error');
      return NextResponse.json({ success: true });
    }

    // 2. TÌM GIAO DỊCH ĐỂ XÁC ĐỊNH ADMIN
    const txGroupQuery = query(collectionGroup(db, 'transactions'));
    const txSnapshot = await getDocs(txGroupQuery);
    
    const targetTxDoc = txSnapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      const dbAmount = parseInt((data.amount || "0").toString().replace(/[,.]/g, ''));
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      return dbAmount === amountNum && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy GD PENDING khớp với ${usernamePart} (${amountNum}đ)`, 'error');
      return NextResponse.json({ success: true });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 3. XÁC THỰC WEBHOOK KEY (LẤY TỪ DB)
    const paymentRef = doc(db, 'admins', actualAdminId, 'settings', 'payment');
    const paymentSnap = await getDoc(paymentRef);
    const dbWebhookKey = paymentSnap.exists() ? (paymentSnap.data().webhookKey || "") : "";

    // SePay thường gửi API Key qua Header 'Authorization' (dạng 'Apikey xxx') hoặc 'x-api-key'
    const authHeader = req.headers.get('Authorization') || "";
    const incomingKey = authHeader.replace(/Apikey\s+/i, '') || req.headers.get('x-api-key') || "";
    
    if (dbWebhookKey && incomingKey !== dbWebhookKey) {
      await logEvent(`Lỗi 401: Sai Webhook Key cho Admin ${actualAdminId}.`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    await logEvent(`Xác thực thành công. Đang kích hoạt cho Admin: ${actualAdminId}`, 'info', actualAdminId);

    // 4. LẤY CẤU HÌNH
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi: Thiếu cấu hình Router/Gói cước.`, 'error', actualAdminId);
      return NextResponse.json({ success: true });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 5. TÍNH TOÁN NGÀY HẾT HẠN
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', actualAdminId, 'hotspot_users', userFsId);
    const existingUserSnap = await getDoc(userRef);
    
    let currentExpiry: Date | undefined = undefined;
    let isNewUser = !existingUserSnap.exists();
    if (existingUserSnap.exists()) {
      const userData = existingUserSnap.data();
      if (userData.expiredAt) currentExpiry = userData.expiredAt.toDate();
    }

    const calculateExpiry = (duration: string, monthsStr: string, baseDate?: Date) => {
      const now = new Date();
      const base = (baseDate && isAfter(baseDate, now)) ? baseDate : now;
      const val = parseInt(duration) || 30;
      const m = parseFloat(monthsStr) || 1;
      const d = duration.toLowerCase();
      if (d.includes('giờ') || d.includes('hour')) return addHours(base, val * m);
      if (d.includes('ngày') || d.includes('day')) return addDays(base, Math.round(val * m));
      if (d.includes('tháng') || d.includes('month')) return addDays(base, Math.round(val * 30 * m));
      return addMonths(base, Math.round(m));
    };

    const expiryDate = calculateExpiry(planConfig.duration, txData.months || "1", currentExpiry);
    const expiryStr = format(expiryDate, 'yyyy-MM-dd');

    // 6. ĐỒNG BỘ MIKROTIK
    const mtAuth = {
      host: routerConfig.host, port: routerConfig.port,
      username: routerConfig.username, password: routerConfig.password
    };

    const usersRes = await getMikroTikUsers(mtAuth);
    const existingMtUser = usersRes.success && Array.isArray(usersRes.data) 
      ? usersRes.data.find((u: any) => u.name === txData.username)
      : null;

    let mtResult;
    if (existingMtUser) {
      mtResult = await upsertMikroTikUser(mtAuth, {
        '.id': existingMtUser['.id'],
        name: txData.username, password: txData.password,
        profile: planConfig.mikrotikProfile, comment: expiryStr, disabled: 'false'
      }, true); 
    } else {
      mtResult = await createMikroTikUser({
        ...mtAuth, hotspotUser: txData.username, hotspotPass: txData.password,
        profile: planConfig.mikrotikProfile, comment: expiryStr
      });
    }

    if (!mtResult.success) {
      await logEvent(`Lỗi MikroTik: ${mtResult.message}`, 'error', actualAdminId);
      return NextResponse.json({ success: true });
    }

    // 7. HOÀN TẤT
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `SePay OK. Mã GD: ${body.referenceCode || 'N/A'}. Hết hạn: ${expiryStr}`,
      referenceCode: body.referenceCode || '',
      activatedAt: serverTimestamp()
    });
    
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      fullName: txData.fullName || 'Khách hàng SePay',
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp(),
      createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
    }, { merge: true });

    await logEvent(`[THÀNH CÔNG] Đã kích hoạt cho ${txData.username}. Hết hạn mới: ${expiryStr}`, 'success', actualAdminId);
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("SePay Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
