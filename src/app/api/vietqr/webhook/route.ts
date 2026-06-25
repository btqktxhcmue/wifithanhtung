
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';

/**
 * @fileOverview API nhận biến động số dư từ VietQR Pro (Webhook).
 * Endpoint: /api/vietqr/webhook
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
      return NextResponse.json({ success: false, message: 'Invalid JSON' }, { status: 400 });
    }

    // 1. Ghi nhật ký thô để debug
    const logEvent = async (msg: string, status: string = 'info') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: JSON.stringify(body, null, 2),
        message: `[VietQR Webhook] ${msg}`,
        status: status,
        adminId: 'vietqr_system',
        createdAt: serverTimestamp()
      }).catch(err => console.error("Log failed:", err));
    };

    // 2. Trích xuất dữ liệu từ VietQR Payload
    // Cấu trúc chuẩn: { amount, description, reference_number, transaction_time }
    const amountNum = body.amount || 0;
    const description = body.description || "";
    const refNo = body.reference_number || "N/A";

    if (amountNum <= 0 || !description) {
      await logEvent(`Dữ liệu không hợp lệ: Tiền=${amountNum}, ND=${description}`, 'error');
      return NextResponse.json({ success: false, message: 'Missing data' }, { status: 200 }); // Vẫn trả 200 để tránh VietQR retry vô hạn
    }

    // 3. Tìm Username từ nội dung chuyển khoản
    // Logic: Lấy phần sau dấu gạch dưới (WIFI_username) hoặc từ cuối cùng
    let usernamePart = "";
    if (description.includes('_')) {
      usernamePart = description.split('_').pop()?.trim().split(' ')[0] || "";
    } else {
      usernamePart = description.split(' ').pop()?.trim() || "";
    }

    await logEvent(`Đang xử lý: User=${usernamePart}, Số tiền=${amountNum.toLocaleString()}đ, Mã GD=${refNo}`, 'info');

    // 4. Truy vấn giao dịch PENDING khớp thông tin
    const txGroupQuery = query(collectionGroup(db, 'transactions'));
    const snapshot = await getDocs(txGroupQuery);
    
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      const dbAmount = (data.amount || "0").toString().replace(/[,.]/g, '');
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      return dbAmount === amountNum.toString() && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy GD 'Đang chờ' nào khớp với User: ${usernamePart} và Số tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' }, { status: 200 });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 5. Lấy cấu hình Router và Gói cước
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi hệ thống: Admin ${actualAdminId} thiếu cấu hình Router/Gói cước`, 'error');
      return NextResponse.json({ success: false, message: 'Config missing' }, { status: 200 });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 6. Tính toán ngày hết hạn (Cộng dồn)
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', actualAdminId, 'hotspot_users', userFsId);
    const existingUserSnap = await getDoc(userRef);
    let currentExpiry: Date | undefined = undefined;
    let isNewUser = !existingUserSnap.exists();
    
    if (existingUserSnap.exists()) {
      const userData = existingUserSnap.data();
      if (userData.expiredAt) {
        currentExpiry = userData.expiredAt.toDate();
      }
    }

    const calculateExpiry = (duration: string, monthsStr: string, baseDate?: Date) => {
      const now = new Date();
      const base = (baseDate && isAfter(baseDate, now)) ? baseDate : now;
      const val = parseInt(duration) || 30;
      const m = parseInt(monthsStr) || 1;
      const d = duration.toLowerCase();
      if (d.includes('giờ') || d.includes('hour')) return addHours(base, val * m);
      if (d.includes('ngày') || d.includes('day')) return addDays(base, val * m);
      return addMonths(base, m);
    };

    const expiryDate = calculateExpiry(planConfig.duration, txData.months || "1", currentExpiry);
    const expiryStr = format(expiryDate, 'yyyy-MM-dd');

    // 7. Đồng bộ sang MikroTik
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
        name: txData.username, 
        password: txData.password,
        profile: planConfig.mikrotikProfile, 
        comment: expiryStr, 
        disabled: 'false'
      }, true);
    } else {
      mtResult = await createMikroTikUser({
        ...mtAuth,
        hotspotUser: txData.username, 
        hotspotPass: txData.password,
        profile: planConfig.mikrotikProfile, 
        comment: expiryStr
      });
    }

    if (!mtResult.success) {
      await logEvent(`Lỗi MikroTik: ${mtResult.message}`, 'error');
      return NextResponse.json({ success: false, message: mtResult.message }, { status: 200 });
    }

    // 8. Cập nhật trạng thái và ngày hết hạn trên Cloud
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Kích hoạt tự động (VietQR). Hạn mới: ${expiryStr}. Ref: ${refNo}`,
      activatedAt: serverTimestamp()
    });
    
    await setDoc(userRef, {
      username: txData.username, 
      password: txData.password,
      fullName: txData.fullName || '',
      status: 'active', 
      planName: planConfig.name, 
      routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), 
      updatedAt: serverTimestamp(),
      createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
    }, { merge: true });

    await logEvent(`Kích hoạt THÀNH CÔNG: ${txData.username} đến ngày ${expiryStr}`, 'success');
    
    return NextResponse.json({
      status: 'success',
      message: 'Transaction processed successfully'
    }, { status: 200 });

  } catch (error: any) {
    console.error("VietQR Webhook Error:", error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
