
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
    // 1. Đọc dữ liệu thô ngay lập tức
    try {
      const clonedReq = req.clone();
      body = await clonedReq.json();
      rawContent = JSON.stringify(body);
    } catch (e) {
      // Nếu không phải JSON, thử đọc text
      rawContent = await req.text();
    }

    // 2. TÌM ADMIN ID ĐỂ GHI LOG (Bắt buộc phải có để hiển thị trong tab Webhook Logs)
    // Ưu tiên tìm qua prefix trong nội dung tin nhắn (ví dụ: WIFI_username)
    const smsContent = body.text || body.message || rawContent || "";
    const sitePrefixMatch = smsContent.match(/^([a-zA-Z0-9]+)_/);
    
    if (sitePrefixMatch) {
      const sitePrefix = sitePrefixMatch[1];
      const adminQuery = query(collectionGroup(db, 'settings'), where('siteName', '==', sitePrefix), limit(1));
      const adminSnap = await getDocs(adminQuery);
      if (!adminSnap.empty) {
        adminId = adminSnap.docs[0].ref.path.split('/')[1];
      }
    }

    // Nếu vẫn không tìm thấy Admin qua prefix, lấy Admin đầu tiên trong hệ thống (Dành cho bản prototype/đơn người dùng)
    if (!adminId) {
      const firstAdminQuery = query(collection(db, 'admins'), limit(1));
      const firstAdminSnap = await getDocs(firstAdminQuery);
      if (!firstAdminSnap.empty) {
        adminId = firstAdminSnap.docs[0].id;
      }
    }

    // Hàm hỗ trợ ghi log (Chỉ hoạt động nếu tìm được adminId)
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

    // 3. GHI LOG BAN ĐẦU (Để kiểm tra MacroDroid gửi gì)
    await logEvent(`Nhận yêu cầu Webhook: ${smsContent.substring(0, 100)}...`, 'info');

    // 4. KIỂM TRA WEBHOOK KEY
    const incomingKey = (body.webhookKey || body.webhookkey || body.key || "").toString();
    if (incomingKey !== WEBHOOK_KEY) {
      await logEvent(`Lỗi 401: Sai Webhook Key (${incomingKey}). Vui lòng kiểm tra lại cấu hình MacroDroid.`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    if (!smsContent) {
      await logEvent('Lỗi: Nội dung tin nhắn trống hoặc sai định dạng JSON', 'error');
      return NextResponse.json({ success: false, message: 'Empty content' });
    }

    // 5. PHÂN TÍCH NỘI DUNG TIN NHẮN
    const amountMatch = smsContent.match(/(?:\+|Số tiền GD:?\s*\+?)([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    const contentMatch = smsContent.match(/(?:Nội dung|ND|GD|Noidung|ND:):?\s*([a-zA-Z0-9_-]+)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    const usernamePart = fullContent.includes('_') ? fullContent.split('_').pop() : fullContent;

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Phân tích thất bại: Không tìm thấy số tiền hoặc username trong nội dung: "${smsContent}"`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    // 6. TÌM GIAO DỊCH PENDING
    const txQuery = query(
      collectionGroup(db, 'transactions'),
      where('status', '==', 'pending'),
      where('amount', '==', amountNum.toString())
    );

    const snapshot = await getDocs(txQuery);
    const targetTxDoc = snapshot.docs.find(d => (d.data().username || "").toLowerCase() === usernamePart.toLowerCase());

    if (!targetTxDoc) {
      await logEvent(`Không tìm thấy giao dịch PENDING nào khớp với User: ${usernamePart} và Số tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const txRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    adminId = txRef.path.split('/')[1]; // Cập nhật adminId chính xác từ giao dịch

    // 7. LẤY CẤU HÌNH & KÍCH HOẠT MIKROTIK
    const routerSnap = await getDoc(doc(db, 'admins', adminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', adminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent('Lỗi hệ thống: Không tìm thấy cấu hình Router hoặc Gói cước tương ứng.', 'error');
      return NextResponse.json({ success: false, message: 'Config missing' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // Tính ngày hết hạn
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
      await updateDoc(txRef, { webhookLog: `MikroTik Error: ${mtResult.message}` });
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 8. HOÀN TẤT
    await updateDoc(txRef, { 
      status: 'success', 
      webhookLog: `Thành công: Đã kích hoạt đến ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp()
    }, { merge: true });

    await logEvent(`Kích hoạt thành công cho ${txData.username}. Hạn dùng: ${expiryStr}`, 'success');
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
