
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';

/**
 * WEBHOOK CHO PAYOS
 * Xử lý xác nhận thanh toán tự động từ nền tảng PayOS.vn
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

    // Ghi log sự kiện vào hệ thống để Admin theo dõi trong phần Nhật ký Webhook
    const logEvent = async (msg: string, status: string = 'info') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: rawContent,
        message: `[PayOS] ${msg}`,
        status: status,
        adminId: 'payos_system',
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log PayOS thất bại:", err));
    };

    // PayOS gửi dữ liệu thanh toán thành công trong field 'data'
    // Tài liệu: https://payos.vn/docs/webhooks/
    const paymentData = body.data;
    
    // Kiểm tra cấu hình và mã thành công (code: "00")
    if (!paymentData || body.code !== "00") {
      await logEvent(`Nhận dữ liệu không hợp lệ hoặc giao dịch chưa thành công. Code: ${body.code}`, 'info');
      return NextResponse.json({ success: true }); // Phải trả về 200 để PayOS không gửi lại liên tục
    }

    const amountNum = paymentData.amount;
    const description = paymentData.description || "";
    
    // Trích xuất username từ nội dung chuyển khoản (Ví dụ: "WIFILINK_user123")
    // Chúng ta lấy phần sau dấu gạch dưới "_"
    let usernamePart = "";
    if (description.includes('_')) {
      usernamePart = description.split('_').pop()?.trim().split(' ')[0] || "";
    } else {
      usernamePart = description.split(' ').pop()?.trim() || "";
    }

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi dữ liệu: Không trích xuất được số tiền (${amountNum}) hoặc username (${usernamePart}) từ nội dung: ${description}`, 'error');
      return NextResponse.json({ success: true });
    }

    await logEvent(`Bắt đầu xử lý: User: ${usernamePart}, Số tiền: ${amountNum.toLocaleString()}đ`, 'info');

    // TÌM GIAO DỊCH ĐANG CHỜ TRONG HỆ THỐNG
    // Sử dụng collectionGroup để quét qua tất cả các admin
    const txGroupQuery = query(collectionGroup(db, 'transactions'));
    const snapshot = await getDocs(txGroupQuery);
    
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      
      // Chuyển số tiền trong DB về số nguyên để so sánh
      const dbAmount = parseInt((data.amount || "0").toString().replace(/[,.]/g, ''));
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      
      return dbAmount === amountNum && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy giao dịch 'Pending' nào khớp với User: ${usernamePart} và Tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: true });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    // Trích xuất adminId từ đường dẫn: admins/{adminId}/transactions/{txId}
    const actualAdminId = targetTxRef.path.split('/')[1];

    // LẤY CẤU HÌNH ROUTER VÀ GÓI CƯỚC CỦA ADMIN SỞ HỮU GIAO DỊCH
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi hệ thống: Admin (ID: ${actualAdminId}) thiếu cấu hình Router hoặc Gói cước.`, 'error');
      return NextResponse.json({ success: true });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // TÍNH TOÁN NGÀY HẾT HẠN (CỘNG DỒN NẾU ĐÃ TỒN TẠI)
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
      // Nếu user chưa hết hạn, tính từ ngày hết hạn cũ. Nếu đã hết hạn, tính từ hôm nay.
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

    // ĐỒNG BỘ LÊN THIẾT BỊ MIKROTIK
    const mtAuth = {
      host: routerConfig.host, 
      port: routerConfig.port,
      username: routerConfig.username, 
      password: routerConfig.password
    };

    // Kiểm tra xem user đã có trên thiết bị chưa
    const usersRes = await getMikroTikUsers(mtAuth);
    const existingMtUser = usersRes.success && Array.isArray(usersRes.data) 
      ? usersRes.data.find((u: any) => u.name === txData.username)
      : null;

    let mtResult;
    if (existingMtUser) {
      // Cập nhật user cũ (Gia hạn)
      mtResult = await upsertMikroTikUser(mtAuth, {
        '.id': existingMtUser['.id'],
        name: txData.username, 
        password: txData.password,
        profile: planConfig.mikrotikProfile, 
        comment: expiryStr, 
        disabled: 'false'
      }, true); 
    } else {
      // Tạo mới hoàn toàn
      mtResult = await createMikroTikUser({
        ...mtAuth,
        hotspotUser: txData.username, 
        hotspotPass: txData.password,
        profile: planConfig.mikrotikProfile, 
        comment: expiryStr
      });
    }

    if (!mtResult.success) {
      await logEvent(`Lỗi MikroTik API: ${mtResult.message}`, 'error');
      return NextResponse.json({ success: true });
    }

    // CẬP NHẬT TRẠNG THÁI GIAO DỊCH TRÊN CLOUD
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `PayOS đã xác nhận. Kích hoạt tự động đến: ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    // LƯU/CẬP NHẬT THÔNG TIN NGƯỜI DÙNG TRÊN CLOUD
    await setDoc(userRef, {
      username: txData.username, 
      password: txData.password,
      fullName: txData.fullName || 'Khách PayOS',
      status: 'active', 
      planName: planConfig.name, 
      routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), 
      updatedAt: serverTimestamp(),
      createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
    }, { merge: true });

    await logEvent(`[XÁC NHẬN THÀNH CÔNG] Đã kích hoạt gói cho ${txData.username}. Hạn dùng mới: ${expiryStr}`, 'success');
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("PayOS Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
