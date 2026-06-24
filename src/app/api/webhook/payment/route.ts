
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { collectionGroup, query, where, getDocs, doc, getDoc, updateDoc, setDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

// Mã bảo mật khớp với ảnh cấu hình MacroDroid của bạn
const WEBHOOK_KEY = "16021986";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    
    // 1. Xác thực webhookKey từ body
    if (body.webhookKey !== WEBHOOK_KEY) {
      console.warn("Xác thực Webhook thất bại: Sai webhookKey");
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const smsContent = body.text || ""; 
    console.log("Nhận SMS Webhook:", smsContent);

    // 2. Phân tách số tiền (Ví dụ: +1,952,500 VND hoặc Số tiền GD: +1,952,500)
    // Regex linh hoạt hơn để bắt được số tiền có dấu cộng, dấu phẩy hoặc dấu chấm
    const amountMatch = smsContent.match(/(?:\+|Số tiền GD:?\s*\+?)([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amount = parseInt(rawAmount);

    // 3. Phân tách nội dung giao dịch (Tìm chuỗi sau "Nội dung giao dịch:" hoặc "Nội dung:")
    // Thường nội dung của bạn có dạng SITE_USERNAME (Ví dụ: WIFILINK_user01)
    const contentMatch = smsContent.match(/Nội dung (?:giao dịch|chuyển khoản|GD):?\s*([a-zA-Z0-9_-]+)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";

    if (amount <= 0 || !fullContent) {
      return NextResponse.json({ success: false, message: 'Không tìm thấy số tiền hoặc nội dung hợp lệ trong SMS' });
    }

    // Tách username từ nội dung (Lấy phần sau dấu gạch dưới cuối cùng)
    const usernamePart = fullContent.includes('_') ? fullContent.split('_').pop() : fullContent;
    
    const { db } = initializeFirebase();
    
    // 4. Tìm giao dịch "pending" khớp với số tiền
    const txQuery = query(
      collectionGroup(db, 'transactions'),
      where('status', '==', 'pending'),
      where('amount', '==', amount.toString())
    );

    const snapshot = await getDocs(txQuery);
    
    // Tìm chính xác transaction khớp với username
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      const dbUsername = (data.username || "").toLowerCase();
      const smsUsername = (usernamePart || "").toLowerCase();
      return dbUsername === smsUsername || fullContent.toLowerCase().includes(dbUsername);
    });

    if (!targetTxDoc) {
      console.error(`Không tìm thấy GD chờ cho: ${usernamePart} với số tiền ${amount}`);
      return NextResponse.json({ success: false, message: 'Không tìm thấy giao dịch chờ khớp với nội dung này' });
    }

    const txData = targetTxDoc.data();
    const pathParts = targetTxDoc.ref.path.split('/');
    const adminId = pathParts[1];

    // 5. Lấy cấu hình Router và Plan
    const routerRef = doc(db, 'admins', adminId, 'routers', txData.routerId);
    const routerSnap = await getDoc(routerRef);
    
    const planRef = doc(db, 'admins', adminId, 'plans', txData.planId);
    const planSnap = await getDoc(planRef);

    if (!routerSnap.exists() || !planSnap.exists()) {
      return NextResponse.json({ success: false, message: 'Thiếu cấu hình Router hoặc Gói cước' });
    }

    const routerConfig = routerSnap.data();
    const planConfig = planSnap.data();

    // 6. Tính toán ngày hết hạn
    const calculateExpiry = (baseDurationStr: string, multiplier: number) => {
      const baseDate = new Date();
      const val = parseInt(baseDurationStr) || 30;
      const durationLower = baseDurationStr.toLowerCase();
      
      if (durationLower.includes('giờ') || durationLower.includes('hour')) 
        return addHours(baseDate, val * multiplier);
      if (durationLower.includes('ngày') || durationLower.includes('day')) 
        return addDays(baseDate, val * multiplier);
      
      return addMonths(baseDate, multiplier);
    };

    const expiryDate = calculateExpiry(planConfig.duration, parseInt(txData.months || "1"));
    const expiryStr = format(expiryDate, 'yyyy-MM-dd HH:mm:ss');

    // 7. Kích hoạt trên MikroTik
    let mtResult;
    const mtAuth = {
      host: routerConfig.host, 
      port: routerConfig.port, 
      username: routerConfig.username, 
      password: routerConfig.password
    };

    if (txData.isRenewal) {
      // Tìm ID người dùng trên MikroTik trước khi update (nếu cần) hoặc dùng thẳng name
      mtResult = await upsertMikroTikUser(mtAuth, {
        name: txData.username, 
        password: txData.password, 
        profile: planConfig.mikrotikProfile, 
        comment: expiryStr,
        disabled: 'false'
      }, false);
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
      throw new Error(`MikroTik Error: ${mtResult.message}`);
    }

    // 8. Cập nhật trạng thái thành công trong Firestore
    await updateDoc(targetTxDoc.ref, { 
      status: 'success', 
      activatedAt: serverTimestamp(),
      expiryDate: expiryStr 
    });
    
    // Đồng bộ vào collection hotspot_users để hiển thị
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', adminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username,
      password: txData.password,
      status: 'active',
      planName: planConfig.name,
      routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate),
      updatedAt: serverTimestamp()
    }, { merge: true });

    console.log(`Kích hoạt thành công cho người dùng: ${txData.username}`);
    return NextResponse.json({ success: true, message: `Đã kích hoạt tài khoản ${txData.username} đến ${expiryStr}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
