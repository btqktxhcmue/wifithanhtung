
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';
import crypto from 'crypto';

/**
 * WEBHOOK CHO PAYOS (Cấu trúc chuẩn 2024)
 * Tự động nhận diện Admin dựa trên giao dịch
 */

function verifySignature(data: any, signature: string, checksumKey: string) {
  if (!checksumKey) return true; 
  
  // PayOS ký trên đối tượng data
  // 1. Sắp xếp keys theo Alphabet
  const sortedData = Object.keys(data)
    .sort()
    .reduce((obj: any, key: string) => {
      obj[key] = data[key];
      return obj;
    }, {});

  // 2. Tạo query string
  const queryString = Object.keys(sortedData)
    .map(key => `${key}=${sortedData[key]}`)
    .join('&');

  // 3. HMAC SHA256
  const hmac = crypto.createHmac('sha256', checksumKey);
  const calculatedSignature = hmac.update(queryString).digest('hex');

  return calculatedSignature === signature;
}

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

    const logEvent = async (msg: string, status: string = 'info', adminId: string = 'payos_system') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: rawContent,
        message: `[PayOS] ${msg}`,
        status: status,
        adminId: adminId,
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log PayOS thất bại:", err));
    };

    // KIỂM TRA TRẠNG THÁI GIAO DỊCH TỪ PAYOS
    // PayOS gửi về: { code: "00", desc: "success", data: {...}, signature: "..." }
    if (body.code !== "00" || !body.data) {
      await logEvent(`Nhận dữ liệu nhưng trạng thái chưa thành công (Code: ${body.code}).`, 'info');
      return NextResponse.json({ success: true });
    }

    const paymentData = body.data;
    const amountNum = paymentData.amount;
    const description = paymentData.description || "";
    
    // 1. TRÍCH XUẤT USERNAME TỪ NỘI DUNG CHUYỂN KHOẢN
    let usernamePart = "";
    if (description.includes('_')) {
      usernamePart = description.split('_').pop()?.trim().split(' ')[0] || "";
    } else {
      usernamePart = description.split(' ').pop()?.trim() || "";
    }

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi: Không tìm thấy thông tin hợp lệ trong nội dung: ${description}`, 'error');
      return NextResponse.json({ success: true });
    }

    // 2. TÌM GIAO DỊCH TRONG TOÀN HỆ THỐNG (COLLECTION GROUP)
    const txGroupQuery = query(collectionGroup(db, 'transactions'));
    const txSnapshot = await getDocs(txGroupQuery);
    
    const targetTxDoc = txSnapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      
      // So khớp số tiền (bỏ qua định dạng dấu phẩy nếu có)
      const dbAmount = parseInt((data.amount || "0").toString().replace(/[,.]/g, ''));
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      
      return dbAmount === amountNum && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy giao dịch 'Chờ thanh toán' khớp với ${usernamePart} (${amountNum}đ)`, 'error');
      return NextResponse.json({ success: true });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    // TRÍCH XUẤT ADMIN ID TỪ ĐƯỜNG DẪN DOCUMENT (/admins/{adminId}/transactions/{txId})
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 3. LẤY CHECKSUM KEY CỦA ADMIN ĐỂ XÁC THỰC CHỮ KÝ
    const paymentRef = doc(db, 'admins', actualAdminId, 'settings', 'payment');
    const paymentSnap = await getDoc(paymentRef);
    const checksumKey = paymentSnap.exists() ? (paymentSnap.data().checksumKey || "") : "";

    if (body.signature && checksumKey) {
      const isValid = verifySignature(body.data, body.signature, checksumKey);
      if (!isValid) {
        await logEvent(`Cảnh báo: Chữ ký PayOS không hợp lệ cho Admin ${actualAdminId}!`, "error", actualAdminId);
        return NextResponse.json({ success: false, message: "Invalid Signature" }, { status: 403 });
      }
    }

    await logEvent(`Xác thực thành công. Đang kích hoạt dịch vụ cho Admin: ${actualAdminId}`, 'info', actualAdminId);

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
      webhookLog: `Xác nhận tự động bởi PayOS. Hết hạn: ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      fullName: txData.fullName || 'Khách hàng PayOS',
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp(),
      createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
    }, { merge: true });

    await logEvent(`[THÀNH CÔNG] Đã kích hoạt cho ${txData.username}. Hết hạn mới: ${expiryStr}`, 'success', actualAdminId);
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("PayOS Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
