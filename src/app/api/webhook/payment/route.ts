
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { collectionGroup, query, where, getDocs, doc, getDoc, updateDoc, setDoc, serverTimestamp, Timestamp, collection } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const WEBHOOK_KEY = "16021986";

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  let body: any = {};
  let adminId: string | null = null;

  try {
    // 1. Ghi log thô ngay lập tức để debug
    try {
      body = await req.json();
    } catch (e) {
      return NextResponse.json({ success: false, message: 'Invalid JSON body' }, { status: 400 });
    }

    const rawContent = JSON.stringify(body);
    const smsContent = body.text || "";

    // 2. Tìm Admin từ nội dung SiteName trong tin nhắn (Ví dụ: HOTSPOT_username)
    const sitePrefixMatch = smsContent.match(/^([a-zA-Z0-9]+)_/);
    if (sitePrefixMatch) {
      const sitePrefix = sitePrefixMatch[1];
      const adminQuery = query(collectionGroup(db, 'settings'), where('siteName', '==', sitePrefix));
      const adminSnap = await getDocs(adminQuery);
      if (!adminSnap.empty) {
        adminId = adminSnap.docs[0].ref.path.split('/')[1];
      }
    }

    // Hàm tiện ích để ghi log vào Firestore
    const logEvent = async (msg: string, status: 'info' | 'success' | 'error' = 'info') => {
      if (adminId) {
        const logRef = doc(collection(db, 'admins', adminId, 'webhook_logs'));
        await setDoc(logRef, {
          rawBody: rawContent,
          message: msg,
          status: status,
          createdAt: serverTimestamp()
        });
      }
      console.log(`[Webhook Log]: ${msg}`);
    };

    // 3. Kiểm tra Webhook Key
    if (body.webhookKey !== WEBHOOK_KEY) {
      await logEvent(`Sai Webhook Key: ${body.webhookKey}`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    await logEvent(`Nhận dữ liệu mới: ${smsContent}`, 'info');

    // 4. Phân tích nội dung tin nhắn
    const amountMatch = smsContent.match(/(?:\+|Số tiền GD:?\s*\+?)([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    const contentMatch = smsContent.match(/(?:Nội dung|ND|GD):?\s*([a-zA-Z0-9_-]+)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    
    // Tách username
    const usernamePart = fullContent.includes('_') ? fullContent.split('_').pop() : fullContent;

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Không tìm thấy số tiền (${amountNum}) hoặc username (${usernamePart}) hợp lệ trong: "${smsContent}"`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    // 5. Tìm giao dịch PENDING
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
    adminId = txRef.path.split('/')[1]; // Cập nhật chính xác adminId từ giao dịch

    // 6. Lấy cấu hình Router & Plan
    const routerSnap = await getDoc(doc(db, 'admins', adminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', adminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent('Lỗi cấu hình: Thiếu Router hoặc Gói cước', 'error');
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
      mtResult = await upsertMikroTikUser(mtAuth, {
        name: txData.username, password: txData.password,
        profile: planConfig.mikrotikProfile, comment: expiryStr, disabled: 'false'
      }, false);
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

    // 9. Cập nhật thành công
    await updateDoc(txRef, { 
      status: 'success', 
      webhookLog: `Kích hoạt thành công đến ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    // Đồng bộ người dùng Hotspot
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
    // Ghi log lỗi hệ thống vào Firestore nếu có thể
    if (adminId) {
      const errRef = doc(collection(db, 'admins', adminId, 'webhook_logs'));
      await setDoc(errRef, {
        rawBody: JSON.stringify(body),
        message: `Lỗi 500: ${error.message}`,
        status: 'error',
        createdAt: serverTimestamp()
      }).catch(() => {});
    }
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
