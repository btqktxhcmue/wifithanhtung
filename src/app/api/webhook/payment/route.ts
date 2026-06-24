
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { collectionGroup, query, where, getDocs, doc, getDoc, updateDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const WEBHOOK_KEY = "16021986";

export async function POST(req: NextRequest) {
  let currentTxRef: any = null;
  
  try {
    const body = await req.json();
    
    // 1. Kiểm tra Webhook Key
    if (body.webhookKey !== WEBHOOK_KEY) {
      return NextResponse.json({ success: false, message: 'Sai Webhook Key' }, { status: 401 });
    }

    const smsContent = body.text || "";
    
    // 2. Tách số tiền (Hỗ trợ định dạng ngân hàng VN)
    const amountMatch = smsContent.match(/(?:\+|Số tiền GD:?\s*\+?)([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    // 3. Tách nội dung (Lấy chuỗi mã/username)
    const contentMatch = smsContent.match(/(?:Nội dung|ND|GD):?\s*([a-zA-Z0-9_-]+)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";

    if (amountNum <= 0 || !fullContent) {
      return NextResponse.json({ success: false, message: 'Không tìm thấy số tiền hoặc nội dung hợp lệ' });
    }

    // Tách username (Giả sử nội dung là SITE_USERNAME)
    const usernamePart = fullContent.includes('_') ? fullContent.split('_').pop() : fullContent;
    
    const { db } = initializeFirebase();
    
    // 4. Tìm giao dịch PENDING
    // Ưu tiên tìm theo username trước để thu hẹp phạm vi nếu index collectionGroup chưa sẵn sàng
    const txQuery = query(
      collectionGroup(db, 'transactions'),
      where('status', '==', 'pending'),
      where('amount', '==', amountNum.toString())
    );

    const snapshot = await getDocs(txQuery);
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      const dbUser = (data.username || "").toLowerCase();
      const smsUser = (usernamePart || "").toLowerCase();
      return dbUser === smsUser || fullContent.toLowerCase().includes(dbUser);
    });

    if (!targetTxDoc) {
      return NextResponse.json({ success: false, message: `Không tìm thấy GD khớp: ${usernamePart} - ${amountNum}` });
    }

    currentTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const adminId = targetTxDoc.ref.path.split('/')[1];

    await updateDoc(currentTxRef, { webhookLog: `Đang xử lý kích hoạt cho ${txData.username}...` });

    // 5. Lấy cấu hình Router & Plan
    const routerRef = doc(db, 'admins', adminId, 'routers', txData.routerId);
    const routerSnap = await getDoc(routerRef);
    
    const planRef = doc(db, 'admins', adminId, 'plans', txData.planId);
    const planSnap = await getDoc(planRef);

    if (!routerSnap.exists() || !planSnap.exists()) {
      const msg = 'Lỗi: Không tìm thấy cấu hình Router hoặc Gói cước trong hệ thống.';
      await updateDoc(currentTxRef, { webhookLog: msg, status: 'failed' });
      return NextResponse.json({ success: false, message: msg });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 6. Tính ngày hết hạn
    const calculateExpiry = (duration: string, months: string) => {
      const base = new Date();
      const val = parseInt(duration) || 30;
      const m = parseInt(months) || 1;
      const d = duration.toLowerCase();
      if (d.includes('giờ') || d.includes('hour')) return addHours(base, val * m);
      if (d.includes('ngày') || d.includes('day')) return addDays(base, val * m);
      return addMonths(base, m);
    };

    const expiryDate = calculateExpiry(planConfig.duration, txData.months || "1");
    const expiryStr = format(expiryDate, 'yyyy-MM-dd HH:mm:ss');

    // 7. Gọi MikroTik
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
      const msg = `Lỗi MikroTik: ${mtResult.message}`;
      await updateDoc(currentTxRef, { webhookLog: msg });
      throw new Error(msg);
    }

    // 8. Cập nhật thành công
    await updateDoc(currentTxRef, { 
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

    return NextResponse.json({ success: true, message: `Kích hoạt thành công ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    if (currentTxRef) {
      await updateDoc(currentTxRef, { webhookLog: `Lỗi 500: ${error.message}` });
    }
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
