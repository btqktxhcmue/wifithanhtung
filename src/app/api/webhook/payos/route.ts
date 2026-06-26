
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';
import crypto from 'crypto';

/**
 * WEBHOOK CHO PAYOS (Sử dụng dynamic key từ Firestore)
 */

function verifySignature(data: any, signature: string, checksumKey: string) {
  if (!checksumKey) return true; // Nếu admin chưa cấu hình key thì tạm bỏ qua (không an toàn)
  
  const sortedData = Object.keys(data)
    .sort()
    .reduce((obj: any, key: string) => {
      obj[key] = data[key];
      return obj;
    }, {});

  const queryString = Object.keys(sortedData)
    .map(key => `${key}=${sortedData[key]}`)
    .join('&');

  const hmac = crypto.createHmac('sha256', checksumKey);
  const calculatedSignature = hmac.update(queryString).digest('hex');

  return calculatedSignature === signature;
}

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  const searchParams = req.nextUrl.searchParams;
  const adminId = searchParams.get('adminId'); // Lấy adminId từ URL để truy xuất key
  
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
        message: `[PayOS] ${msg}`,
        status: status,
        adminId: adminId || 'payos_system',
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log PayOS thất bại:", err));
    };

    if (!adminId) {
      await logEvent("Lỗi: Thiếu tham số adminId trong URL Webhook!", "error");
      return NextResponse.json({ success: false, message: "Missing adminId" }, { status: 400 });
    }

    // 1. LẤY CHECKSUM KEY DYNAMIC TỪ FIRESTORE
    const paymentRef = doc(db, 'admins', adminId, 'settings', 'payment');
    const paymentSnap = await getDoc(paymentRef);
    const checksumKey = paymentSnap.exists() ? (paymentSnap.data().checksumKey || "") : "";

    // 2. KIỂM TRA CHỮ KÝ BẢO MẬT
    if (body.data && body.signature) {
      const isValid = verifySignature(body.data, body.signature, checksumKey);
      if (!isValid && checksumKey) {
        await logEvent("Cảnh báo: Chữ ký Webhook không hợp lệ! Vui lòng kiểm tra lại Checksum Key trong Admin.", "error");
        return NextResponse.json({ success: false, message: "Invalid Signature" }, { status: 403 });
      }
    }

    const paymentData = body.data;
    if (!paymentData || (body.code !== "00" && body.success !== true)) {
      await logEvent(`Nhận dữ liệu nhưng giao dịch chưa thành công hoặc là tin nhắn test.`, 'info');
      return NextResponse.json({ success: true });
    }

    const amountNum = paymentData.amount;
    const description = paymentData.description || "";
    
    // 3. TRÍCH XUẤT USERNAME
    let usernamePart = "";
    if (description.includes('_')) {
      usernamePart = description.split('_').pop()?.trim().split(' ')[0] || "";
    } else {
      usernamePart = description.split(' ').pop()?.trim() || "";
    }

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi: Không tìm thấy Username hợp lệ trong nội dung: ${description}`, 'error');
      return NextResponse.json({ success: true });
    }

    await logEvent(`Đang xử lý: User ${usernamePart}, Tiền ${amountNum.toLocaleString()}đ`, 'info');

    // 4. TÌM GIAO DỊCH TRONG HỆ THỐNG CỦA CHÍNH ADMIN ĐÓ
    const txRef = collection(db, 'admins', adminId, 'transactions');
    const txSnapshot = await getDocs(txRef);
    
    const targetTxDoc = txSnapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      const dbAmount = parseInt((data.amount || "0").toString().replace(/[,.]/g, ''));
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      return dbAmount === amountNum && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy GD 'Pending' khớp với ${usernamePart} số tiền ${amountNum}đ trong hệ thống của Admin ${adminId}`, 'error');
      return NextResponse.json({ success: true });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();

    // 5. LẤY CẤU HÌNH THIẾT BỊ
    const routerSnap = await getDoc(doc(db, 'admins', adminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', adminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi: Admin ${adminId} thiếu cấu hình Router hoặc Gói cước.`, 'error');
      return NextResponse.json({ success: true });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 6. TÍNH TOÁN NGÀY HẾT HẠN (CỘNG DỒN)
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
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

    // 7. ĐỒNG BỘ MIKROTIK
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
      await logEvent(`Lỗi MikroTik: ${mtResult.message}`, 'error');
      return NextResponse.json({ success: true });
    }

    // 8. HOÀN TẤT GIAO DỊCH
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Xác nhận tự động bởi PayOS. Hạn mới: ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      fullName: txData.fullName || 'Khách hàng PayOS',
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp(),
      createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
    }, { merge: true });

    await logEvent(`[THÀNH CÔNG] Đã kích hoạt ${txData.username}. Hết hạn: ${expiryStr}`, 'success');
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("PayOS Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
