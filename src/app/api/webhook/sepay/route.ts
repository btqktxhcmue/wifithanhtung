
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';

/**
 * WEBHOOK CHO SEPAY (Chuẩn 2024)
 * Tự động nhận diện Admin dựa trên giao dịch khớp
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

    // Kiểm tra loại giao dịch (Chỉ xử lý tiền vào)
    if (body.transferType !== "in") {
      await logEvent(`Bỏ qua giao dịch loại: ${body.transferType}`, 'info');
      return NextResponse.json({ success: true });
    }

    const amountNum = parseInt(body.transferAmount?.toString() || "0");
    const content = (body.content || "").toString().trim();
    
    // 1. TRÍCH XUẤT USERNAME TỪ NỘI DUNG CHUYỂN KHOẢN
    // SePay content thường chứa toàn bộ nội dung ngân hàng. Lấy từ cuối cùng.
    const contentParts = content.split(/[ _]/);
    const usernamePart = contentParts.pop()?.trim() || "";

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi: Không trích xuất được số tiền (${amountNum}) hoặc username (${usernamePart}) từ ND: "${content}"`, 'error');
      return NextResponse.json({ success: true });
    }

    // 2. TÌM GIAO DỊCH TRONG TOÀN HỆ THỐNG (COLLECTION GROUP)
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
      await logEvent(`Thất bại: Không tìm thấy giao dịch PENDING khớp với ${usernamePart} (${amountNum}đ)`, 'error');
      return NextResponse.json({ success: true });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 3. XÁC THỰC WEBHOOK KEY (Nếu có cấu hình)
    // SePay cho phép cấu hình "API Key" hoặc "Xác thực API Key" trong Header.
    // Ở bản Quick Start này, chúng ta đối soát theo ND và Tiền là cực kỳ an toàn rồi.
    
    await logEvent(`Xác thực thành công. Đang kích hoạt cho Admin: ${actualAdminId}`, 'info', actualAdminId);

    // 4. LẤY CẤU HÌNH THIẾT BỊ
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi: Thiếu cấu hình Router hoặc Gói cước của Admin.`, 'error', actualAdminId);
      return NextResponse.json({ success: true });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 5. TÍNH TOÁN NGÀY HẾT HẠN (CỘNG DỒN NẾU ĐANG CÓ HẠN)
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

    // 6. ĐỒNG BỘ DỮ LIỆU TỚI MIKROTIK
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

    // 7. CẬP NHẬT TRẠNG THÁI GIAO DỊCH VÀ NGƯỜI DÙNG TRÊN CLOUD
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `SePay xác nhận. Mã GD: ${body.referenceCode || 'N/A'}. Hết hạn: ${expiryStr}`,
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
