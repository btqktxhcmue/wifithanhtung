
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';

/**
 * WEBHOOK CHO MUA4G.COM
 * Nhận diện Admin dựa trên giao dịch khớp và xác thực Signature từ cấu hình Admin đó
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

    const logEvent = async (msg: string, status: string = 'info', adminId: string = 'mua4g_system') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: rawContent,
        message: `[Mua4G] ${msg}`,
        status: status,
        adminId: adminId,
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log Mua4G thất bại:", err));
    };

    const amountNum = parseInt(body.amount?.toString() || "0");
    const comment = (body.comment || "").toString().trim();
    const incomingSignature = (body.signature || "").toString().trim();
    
    // 1. TRÍCH XUẤT USERNAME TỪ COMMENT
    const contentParts = comment.split(/[ _]/);
    const usernamePart = contentParts.pop()?.trim() || "";

    if (amountNum <= 0 || !usernamePart || !incomingSignature) {
      await logEvent(`Lỗi: Dữ liệu không hợp lệ hoặc thiếu Signature từ Mua4G.`, 'error');
      return NextResponse.json({ success: false, message: 'Invalid data' });
    }

    // 2. TÌM GIAO DỊCH TRONG TOÀN HỆ THỐNG ĐỂ XÁC ĐỊNH ADMIN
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
      await logEvent(`Thất bại: Không tìm thấy giao dịch đang chờ khớp với User: ${usernamePart} (${amountNum}đ)`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 3. XÁC THỰC SIGNATURE TỪ CẤU HÌNH CỦA ADMIN ĐÓ
    const paymentRef = doc(db, 'admins', actualAdminId, 'settings', 'payment');
    const paymentSnap = await getDoc(paymentRef);
    const dbSignature = paymentSnap.exists() ? (paymentSnap.data().mua4gSignature || "") : "";

    if (!dbSignature) {
      await logEvent(`Lỗi: Admin ${actualAdminId} chưa cấu hình Mua4G Signature.`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: 'Admin signature not configured' }, { status: 403 });
    }

    if (incomingSignature !== dbSignature) {
      await logEvent(`Lỗi 403: Sai Signature. Có thể đây là yêu cầu giả mạo.`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: 'Invalid signature' }, { status: 403 });
    }

    await logEvent(`Xác thực Mua4G thành công. Đang tiến hành kích hoạt...`, 'info', actualAdminId);

    // 4. LẤY CẤU HÌNH THIẾT BỊ
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi: Không tìm thấy cấu hình Router/Gói cước của Admin.`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: 'Config missing' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 5. TÍNH TOÁN NGÀY HẾT HẠN (CỘNG DỒN)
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

    // 6. ĐỒNG BỘ LÊN ROUTER MIKROTIK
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
      await logEvent(`Lỗi Router MikroTik: ${mtResult.message}`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 7. CẬP NHẬT TRẠNG THÁI GIAO DỊCH VÀ NGƯỜI DÙNG
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Mua4G OK. Mã GD: ${body.tranId || 'N/A'}. Hết hạn: ${expiryStr}`,
      referenceCode: body.tranId?.toString() || '',
      activatedAt: serverTimestamp()
    });
    
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      fullName: txData.fullName || 'Khách hàng Mua4G',
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp(),
      createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
    }, { merge: true });

    await logEvent(`[THÀNH CÔNG] Đã kích hoạt cho ${txData.username}. Hết hạn mới: ${expiryStr}`, 'success', actualAdminId);
    return NextResponse.json({ success: true, message: 'Activated successfully' });

  } catch (error: any) {
    console.error("Mua4G Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
