
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, where, getDocs, getDoc, updateDoc, Timestamp } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser } from '@/actions/mikrotik';
import { format, addHours, addDays, addMonths } from 'date-fns';

const WEBHOOK_KEY = "16021986";

export async function POST(req: NextRequest) {
  const { db } = initializeFirebase();
  const searchParams = req.nextUrl.searchParams;
  const adminId = searchParams.get('adminId');
  
  let body: any = {};
  let rawContent = "";

  try {
    rawContent = await req.text();
    try {
      body = JSON.parse(rawContent);
    } catch (e) {
      body = { text: rawContent };
    }

    // Hàm ghi log vào kho chung (Global Logs)
    const logEvent = async (msg: string, status: string = 'info') => {
      const logRef = doc(collection(db, 'webhook_logs'));
      await setDoc(logRef, {
        rawBody: rawContent,
        message: msg,
        status: status,
        adminId: adminId || 'unknown',
        createdAt: serverTimestamp()
      }).catch(err => console.error("Ghi Log chung thất bại:", err));
    };

    // GHI LOG CHUNG NGAY LẬP TỨC
    await logEvent(`[WEBHOOK] Nhận yêu cầu mới`, 'info');

    // 2. KIỂM TRA WEBHOOK KEY
    const incomingKey = (body.webhookKey || body.webhookkey || body.key || "").toString();
    if (incomingKey !== WEBHOOK_KEY) {
      await logEvent(`Lỗi 401: Sai Webhook Key. Nhận: "${incomingKey}"`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const smsContent = body.text || body.message || rawContent || "";
    
    // 3. PHÂN TÍCH NỘI DUNG (Cải tiến cho BIDV và các ngân hàng khác)
    // Regex linh hoạt cho số tiền: hỗ trợ "Số tiền GD", "Số tiên GD", "Số tiền", v.v.
    const amountMatch = smsContent.match(/(?:Số ti[êề]n GD|Số tiền|GD|Amount):?\s*[\+\-]?\s*([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    // Regex linh hoạt cho nội dung: lấy toàn bộ chuỗi sau tiền tố cho đến hết dòng
    const contentMatch = smsContent.match(/(?:Nội dung giao dịch|Nội dung|ND|ND:|GD):?\s*(.+?)(?:\r|\n|$)/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    
    // Xử lý username từ chuỗi kiểu "LONG NHI WIFI_888888" -> lấy "888888"
    const usernamePart = fullContent.includes('_') 
      ? fullContent.split('_').pop()?.trim() 
      : fullContent.split(' ').pop()?.trim();

    if (amountNum <= 0 || !usernamePart) {
      await logEvent(`Lỗi dữ liệu: Không trích xuất được số tiền (${amountNum}) hoặc username (${usernamePart}) từ: "${smsContent}"`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    await logEvent(`Đã trích xuất: User: ${usernamePart}, Tiền: ${amountNum.toLocaleString()}đ`, 'info');

    // 4. TÌM GIAO DỊCH PENDING (Tìm trong tất cả các admin để đảm bảo kích hoạt đúng)
    // Sử dụng collectionGroup để tìm kiếm xuyên suốt nếu không có adminId chính xác
    let snapshot;
    if (adminId && adminId !== 'unknown') {
      snapshot = await getDocs(query(
        collection(db, 'admins', adminId, 'transactions'), 
        where('status', '==', 'pending'), 
        where('amount', '==', amountNum.toString())
      ));
    } else {
      // Fallback: Tìm trong tất cả các giao dịch đang chờ
      const txGroupQuery = query(collectionGroup(db, 'transactions'), where('status', '==', 'pending'), where('amount', '==', amountNum.toString()));
      snapshot = await getDocs(txGroupQuery);
    }
    
    const targetTxDoc = snapshot.docs.find(d => (d.data().username || "").toLowerCase() === usernamePart.toLowerCase());

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy GD PENDING khớp với User: ${usernamePart}, Tiền: ${amountNum}`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found' });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    // Lấy adminId thực tế từ đường dẫn document
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 5. KÍCH HOẠT MIKROTIK
    const routerSnap = await getDoc(doc(db, 'admins', actualAdminId, 'routers', txData.routerId));
    const planSnap = await getDoc(doc(db, 'admins', actualAdminId, 'plans', txData.planId));

    if (!routerSnap.exists() || !planSnap.exists()) {
      await logEvent(`Lỗi hệ thống: Thiếu cấu hình Router hoặc Gói cước của Admin (ID: ${actualAdminId})`, 'error');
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
      await logEvent(`Lỗi kết nối Router: ${mtResult.message}`, 'error');
      return NextResponse.json({ success: false, message: mtResult.message });
    }

    // 6. HOÀN TẤT
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Thành công: Hạn dùng ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', actualAdminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp()
    }, { merge: true });

    await logEvent(`Kích hoạt thành công: ${txData.username}. Hết hạn: ${expiryStr}`, 'success');
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
