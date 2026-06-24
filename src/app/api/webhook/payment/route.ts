
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { collectionGroup, query, where, getDocs, doc, getDoc, updateDoc, setDoc, serverTimestamp, Timestamp, collection, limit } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const WEBHOOK_KEY = "16021986";

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  const searchParams = req.nextUrl.searchParams;
  
  // Lấy adminId từ URL để biết log này thuộc về ai
  let adminId = searchParams.get('adminId');
  
  let body: any = {};
  let rawContent = "";

  try {
    // 1. Đọc dữ liệu thô
    const textContent = await req.text();
    rawContent = textContent;
    
    try {
      body = JSON.parse(textContent);
    } catch (e) {
      // Nếu không phải JSON, tạo object giả lập từ text
      body = { text: textContent };
    }

    // 2. GHI LOG NGAY LẬP TỨC (Không điều kiện)
    // Nếu không có adminId trong URL, cố gắng tìm admin đầu tiên để người dùng vẫn thấy log
    if (!adminId) {
      try {
        const firstAdminSnap = await getDocs(query(collection(db, 'admins'), limit(1)));
        if (!firstAdminSnap.empty) adminId = firstAdminSnap.docs[0].id;
      } catch (e) {}
    }

    const logEvent = async (msg: string, status: string = 'info') => {
      if (adminId) {
        const logRef = doc(collection(db, 'admins', adminId, 'webhook_logs'));
        await setDoc(logRef, {
          rawBody: rawContent,
          message: msg,
          status: status,
          createdAt: serverTimestamp()
        }).catch(err => console.error("Firestore Log Error:", err));
      }
    };

    await logEvent(`[WEBHOOK INCOMING] Nhận bản tin từ MacroDroid`, 'info');

    // 3. KIỂM TRA WEBHOOK KEY
    const incomingKey = (body.webhookKey || body.webhookkey || body.key || "").toString();
    if (incomingKey !== WEBHOOK_KEY) {
      await logEvent(`Lỗi 401: Sai Webhook Key (${incomingKey}). Bạn phải gửi kèm "webhookKey": "${WEBHOOK_KEY}"`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const smsContent = body.text || body.message || rawContent || "";
    if (!smsContent || smsContent.length < 5) {
      await logEvent('Lỗi: Nội dung tin nhắn quá ngắn hoặc trống', 'error');
      return NextResponse.json({ success: false, message: 'Content too short' });
    }

    // 4. PHÂN TÍCH NỘI DUNG TIN NHẮN
    const amountMatch = smsContent.match(/(?:\+|Số tiền GD:?\s*\+?)([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    const contentMatch = smsContent.match(/(?:Nội dung|ND|GD|Noidung|ND:):?\s*([a-zA-Z0-9_-]+)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    const usernamePart = fullContent.includes('_') ? fullContent.split('_').pop() : fullContent;

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Phân tích thất bại: Không tìm thấy số tiền hoặc username. Nội dung: "${smsContent}"`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    // 5. TÌM GIAO DỊCH PENDING
    // Vì adminId đã có từ URL, chúng ta tìm trực tiếp trong subcollection của admin đó để nhanh và chính xác
    const txRef = collection(db, 'admins', adminId!, 'transactions');
    const txQuery = query(txRef, where('status', '==', 'pending'), where('amount', '==', amountNum.toString()));
    const snapshot = await getDocs(txQuery);
    
    const targetTxDoc = snapshot.docs.find(d => (d.data().username || "").toLowerCase() === usernamePart.toLowerCase());

    if (!targetTxDoc) {
      await logEvent(`Không tìm thấy GD PENDING khớp với User: ${usernamePart} và Số tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();

    // 6. LẤY CẤU HÌNH & KÍCH HOẠT MIKROTIK
    const routerSnap = await getDoc(doc(db, 'admins', adminId!, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', adminId!, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent('Lỗi: Thiếu cấu hình Router hoặc Gói cước.', 'error');
      return NextResponse.json({ success: false, message: 'Config missing' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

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
      await updateDoc(targetTxRef, { webhookLog: `MikroTik Error: ${mtResult.message}` });
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 7. HOÀN TẤT
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Kích hoạt thành công đến ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', adminId!, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp()
    }, { merge: true });

    await logEvent(`Kích hoạt thành công cho ${txData.username}. Hạn dùng: ${expiryStr}`, 'success');
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
