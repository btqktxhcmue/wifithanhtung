import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths, isAfter } from 'date-fns';

/**
 * WEBHOOK CHO MACRODROID (Tên mới: paymacrodroid)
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

    const logEvent = async (msg: string, status: string = 'info', logAdminId: string = 'unknown') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: rawContent,
        message: `[SMS] ${msg}`,
        status: status,
        adminId: logAdminId,
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log chung thất bại:", err));
    };

    const smsContent = body.text || body.message || rawContent || "";
    
    // 1. TRÍCH XUẤT DỮ LIỆU TỪ SMS
    // Tìm số tiền (hỗ trợ nhiều định dạng ngân hàng Việt Nam)
    const amountMatch = smsContent.match(/(?:Số ti[êềe]n GD|Số tiền|Số tiên|Amount|GD):?\s*[\+\-]?\s*([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    // Tìm nội dung chuyển khoản để lấy username
    const contentMatch = smsContent.match(/(?:Nội dung giao dịch|Nội dung|ND|ND:):?\s*(.+?)(?=\s*(?:M[ãaă]\s*giao\s*d[ịi]ch|Ma giao dich|Ma GD|[\r\n]|$))/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    
    let usernamePart = "";
    if (fullContent.includes('_')) {
      usernamePart = fullContent.split('_').pop()?.trim().split(' ')[0] || "";
    } else {
      usernamePart = fullContent.split(' ').pop()?.trim() || "";
    }

    // Fallback nếu không lấy được username từ nội dung chuẩn
    if (usernamePart.toUpperCase() === 'VND' || !usernamePart) {
       const retryMatch = smsContent.match(/(?:WIFI|WIFILINK)_([a-zA-Z0-9]+)/i);
       if (retryMatch) usernamePart = retryMatch[1];
    }

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi dữ liệu: Không trích xuất được số tiền (${amountNum}) hoặc username (${usernamePart})`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    // 2. TÌM GIAO DỊCH KHỚP (COLLECTION GROUP)
    const txGroupQuery = query(collectionGroup(db, 'transactions'));
    const snapshot = await getDocs(txGroupQuery);
    
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      const dbAmount = parseInt((data.amount || "0").toString().replace(/[,.]/g, ''));
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      return dbAmount === amountNum && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy GD PENDING khớp với User: ${usernamePart}, Tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 3. KIỂM TRA WEBHOOK KEY CỦA ADMIN ĐÓ (Lấy từ Firestore)
    const paymentRef = doc(db, 'admins', actualAdminId, 'settings', 'payment');
    const paymentSnap = await getDoc(paymentRef);
    const dbWebhookKey = paymentSnap.exists() ? (paymentSnap.data().webhookKey || "16021986") : "16021986";

    const incomingKey = (body.webhookKey || body.webhookkey || body.key || "").toString();
    if (incomingKey !== dbWebhookKey) {
      await logEvent(`Lỗi 401: Sai Webhook Key cho Admin ${actualAdminId}.`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    await logEvent(`Xác thực thành công. Đang kích hoạt cho ${usernamePart}`, 'info', actualAdminId);

    // 4. LẤY CẤU HÌNH VÀ KÍCH HOẠT MIKROTIK
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi: Thiếu cấu hình Router/Gói cước.`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: 'Config missing' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // TÍNH TOÁN NGÀY HẾT HẠN (CỘNG DỒN)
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
      await logEvent(`Lỗi MikroTik: ${mtResult.message}`, 'error', actualAdminId);
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 5. HOÀN TẤT
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Kích hoạt SMS thành công. Hạn mới: ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    await setDoc(userRef, {
      username: txData.username, 
      password: txData.password,
      fullName: txData.fullName || 'Khách hàng SMS',
      status: 'active', 
      planName: planConfig.name, 
      routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), 
      updatedAt: serverTimestamp(),
      createdAt: isNewUser ? serverTimestamp() : existingUserSnap.data()?.createdAt || serverTimestamp()
    }, { merge: true });

    await logEvent(`[THÀNH CÔNG] Đã kích hoạt cho ${txData.username}. Hết hạn mới: ${expiryStr}`, 'success', actualAdminId);
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
