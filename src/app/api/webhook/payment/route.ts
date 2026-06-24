
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { collectionGroup, query, where, getDocs, doc, getDoc, updateDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const API_KEY = "WIFILINK_SECURE_KEY_2026"; // Bạn hãy cấu hình key này trong MacroDroid Header: x-api-key

export async function POST(req: NextRequest) {
  const apiKey = req.headers.get('x-api-key');

  if (apiKey !== API_KEY) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const smsContent = body.text || ""; // MacroDroid gửi nội dung SMS qua trường "text"

    console.log("Nhận SMS Webhook:", smsContent);

    // 1. Phân tách số tiền (Ví dụ: +1,952,500 VND)
    const amountMatch = smsContent.match(/\+([0-9,.]+)\s*VND/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amount = parseInt(rawAmount);

    // 2. Phân tách nội dung (Ví dụ: Nội dung giao dịch: WIFILINK_user01)
    const contentMatch = smsContent.match(/Nội dung (?:giao dịch|chuyển khoản):\s*(.*)/i);
    const content = contentMatch ? contentMatch[1].trim() : "";

    if (amount <= 0 || !content) {
      return NextResponse.json({ success: false, message: 'Không tìm thấy số tiền hoặc nội dung' });
    }

    // 3. Tìm giao dịch "pending" khớp với username trong nội dung
    // Giả định nội dung có dạng: SITE_USERNAME (ví dụ: WIFILINK_admin)
    const usernamePart = content.split('_').pop() || content;
    
    const { db } = initializeFirebase();
    const txQuery = query(
      collectionGroup(db, 'transactions'),
      where('status', '==', 'pending'),
      where('amount', '==', amount.toString())
    );

    const snapshot = await getDocs(txQuery);
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      return data.username.toLowerCase() === usernamePart.toLowerCase() || content.toLowerCase().includes(data.username.toLowerCase());
    });

    if (!targetTxDoc) {
      return NextResponse.json({ success: false, message: 'Không tìm thấy giao dịch chờ khớp với nội dung này' });
    }

    const txData = targetTxDoc.data();
    const pathParts = targetTxDoc.ref.path.split('/');
    const adminId = pathParts[1];

    // 4. Lấy cấu hình Router và Plan
    const routerRef = doc(db, 'admins', adminId, 'routers', txData.routerId);
    const routerSnap = await getDoc(routerRef);
    
    const planRef = doc(db, 'admins', adminId, 'plans', txData.planId);
    const planSnap = await getDoc(planRef);

    if (!routerSnap.exists() || !planSnap.exists()) {
      return NextResponse.json({ success: false, message: 'Thiếu cấu hình Router hoặc Plan' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 5. Tính toán ngày hết hạn
    const calculateExpiry = (baseDurationStr: string, multiplier: number) => {
      const baseDate = new Date();
      const val = parseInt(baseDurationStr) || 30;
      if (baseDurationStr.toLowerCase().includes('giờ')) return addHours(baseDate, val * multiplier);
      if (baseDurationStr.toLowerCase().includes('ngày')) return addDays(baseDate, val * multiplier);
      return addMonths(baseDate, multiplier);
    };

    const expiryDate = calculateExpiry(planConfig.duration, parseInt(txData.months || "1"));
    const expiryStr = format(expiryDate, 'yyyy-MM-dd HH:mm:ss');

    // 6. Kích hoạt trên MikroTik
    let mtResult;
    if (txData.isRenewal) {
      mtResult = await upsertMikroTikUser({
        host: routerConfig.host, port: routerConfig.port, username: routerConfig.username, password: routerConfig.password
      }, {
        name: txData.username, password: txData.password, profile: planConfig.mikrotikProfile, comment: expiryStr
      }, false);
    } else {
      mtResult = await createMikroTikUser({
        host: routerConfig.host, port: routerConfig.port, username: routerConfig.username, password: routerConfig.password,
        hotspotUser: txData.username, hotspotPass: txData.password, profile: planConfig.mikrotikProfile, comment: expiryStr
      });
    }

    if (!mtResult.success) {
      throw new Error(mtResult.message);
    }

    // 7. Cập nhật trạng thái thành công
    await updateDoc(targetTxDoc.ref, { status: 'success', activatedAt: serverTimestamp() });
    
    // Đồng bộ user
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      status: 'active',
      planName: planConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate),
      updatedAt: serverTimestamp()
    }, { merge: true });

    return NextResponse.json({ success: true, message: `Kích hoạt thành công cho ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
