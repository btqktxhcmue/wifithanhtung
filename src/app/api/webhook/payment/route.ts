
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { collectionGroup, query, where, getDocs, doc, getDoc, updateDoc, setDoc, serverTimestamp, Timestamp, collection, limit } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const WEBHOOK_KEY = "16021986";

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  let body: any = {};
  let adminId: string | null = null;
  let rawContent = "";

  try {
    // 1. Đọc dữ liệu thô
    try {
      body = await req.json();
      rawContent = JSON.stringify(body);
    } catch (e) {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
    }

    const smsContent = body.text || body.message || "";
    // Hỗ trợ cả WebhookKey hoa/thường
    const incomingKey = body.webhookKey || body.webhookkey || body.key || "";

    // 2. Tìm Admin ID càng sớm càng tốt để ghi log
    // Cách 1: Tìm qua tiền tố (Ví dụ: WIFI_username)
    const sitePrefixMatch = smsContent.match(/^([a-zA-Z0-9]+)_/);
    if (sitePrefixMatch) {
      const sitePrefix = sitePrefixMatch[1];
      const adminQuery = query(collectionGroup(db, 'settings'), where('siteName', '==', sitePrefix), limit(1));
      const adminSnap = await getDocs(adminQuery);
      if (!adminSnap.empty) {
        adminId = adminSnap.docs[0].ref.path.split('/')[1];
      }
    }

    // Cách 2: Nếu chưa tìm thấy, lấy Admin ID đầu tiên trong hệ thống (Dùng cho prototype đơn lẻ)
    if (!adminId) {
      const firstAdminQuery = query(collection(db, 'admins'), limit(1));
      const firstAdminSnap = await getDocs(firstAdminQuery);
      if (!firstAdminSnap.empty) {
        adminId = firstAdminSnap.docs[0].id;
      }
    }

    // Hàm ghi log vào Firestore
    const logEvent = async (msg: string, status: string = 'info') => {
      if (adminId) {
        const logRef = doc(collection(db, 'admins', adminId, 'webhook_logs'));
        await setDoc(logRef, {
          rawBody: rawContent,
          message: msg,
          status: status,
          createdAt: serverTimestamp()
        });
      }
    };

    // 3. Kiểm tra Webhook Key (Lỗi 401)
    if (incomingKey.toString() !== WEBHOOK_KEY) {
      await logEvent(`Lỗi 401: Sai Webhook Key (${incomingKey})`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    if (!smsContent) {
      await logEvent('Lỗi: Nội dung tin nhắn trống', 'error');
      return NextResponse.json({ success: false, message: 'Empty content' });
    }

    await logEvent(`Nhận dữ liệu: ${smsContent}`, 'info');

    // 4. Phân tích nội dung tin nhắn
    const amountMatch = smsContent.match(/(?:\+|Số tiền GD:?\s*\+?)([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    const contentMatch = smsContent.match(/(?:Nội dung|ND|GD|Noidung):?\s*([a-zA-Z0-9_-]+)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    
    // Tách lấy username từ nội dung (ví dụ: WIFI_abc -> abc)
    const usernamePart = fullContent.includes('_') ? fullContent.split('_').pop() : fullContent;

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Phân tích thất bại: Số tiền=${amountNum}, User=${usernamePart}. Tin nhắn: "${smsContent}"`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    // 5. Tìm giao dịch PENDING trên toàn hệ thống
    const txQuery = query(
      collectionGroup(db, 'transactions'),
      where('status', '==', 'pending'),
      where('amount', '==', amountNum.toString())
    );

    const snapshot = await getDocs(txQuery);
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      return (data.username || "").toLowerCase() === usernamePart.toLowerCase();
    });

    if (!targetTxDoc) {
      await logEvent(`Không tìm thấy giao dịch PENDING cho ${usernamePart} với số tiền ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const txRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    adminId = txRef.path.split('/')[1]; // Cập nhật lại adminId chính xác từ giao dịch

    // 6. Lấy cấu hình Router & Plan
    const routerSnap = await getDoc(doc(db, 'admins', adminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', adminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent('Lỗi hệ thống: Thiếu cấu hình Router hoặc Gói cước', 'error');
      return NextResponse.json({ success: false, message: 'Config missing' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 7. Tính ngày hết hạn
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

    // 8. Gọi MikroTik
    const mtAuth = {
      host: routerConfig.host, port: routerConfig.port,
      username: routerConfig.username, password: routerConfig.password
    };

    let mtResult;
    if (txData.isRenewal) {
      // Gia hạn: dùng upsert để cập nhật comment (ngày hết hạn)
      mtResult = await upsertMikroTikUser(mtAuth, {
        name: txData.username, password: txData.password,
        profile: planConfig.mikrotikProfile, comment: expiryStr, disabled: 'false'
      }, true); 
    } else {
      // Tạo mới
      mtResult = await createMikroTikUser({
        ...mtAuth,
        hotspotUser: txData.username, hotspotPass: txData.password,
        profile: planConfig.mikrotikProfile, comment: expiryStr
      });
    }

    if (!mtResult.success) {
      await logEvent(`Lỗi Router MikroTik: ${mtResult.message}`, 'error');
      await updateDoc(txRef, { webhookLog: `MikroTik Error: ${mtResult.message}` });
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 9. Hoàn tất kích hoạt
    await updateDoc(txRef, { 
      status: 'success', 
      webhookLog: `Thành công: Kích hoạt đến ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    // Cập nhật thông tin người dùng lên Cloud
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp()
    }, { merge: true });

    await logEvent(`Kích hoạt thành công cho ${txData.username}. Hạn dùng mới: ${expiryStr}`, 'success');

    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Internal Error:", error);
    if (adminId) {
      const errRef = doc(collection(db, 'admins', adminId, 'webhook_logs'));
      await setDoc(errRef, {
        rawBody: rawContent,
        message: `Lỗi hệ thống 500: ${error.message}`,
        status: 'error',
        createdAt: serverTimestamp()
      }).catch(() => {});
    }
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
