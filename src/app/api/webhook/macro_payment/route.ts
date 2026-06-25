
import { NextRequest, NextResponse } from 'next/server';
import { initializeFirebase } from '@/firebase/config';
import { doc, setDoc, serverTimestamp, collection, query, getDocs, getDoc, updateDoc, Timestamp, collectionGroup } from 'firebase/firestore';
import { createMikroTikUser, upsertMikroTikUser, getMikroTikUsers } from '@/actions/mikrotik';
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

    // 1. KIỂM TRA WEBHOOK KEY
    const incomingKey = (body.webhookKey || body.webhookkey || body.key || "").toString();
    if (incomingKey !== WEBHOOK_KEY) {
      await logEvent(`Lỗi 401: Sai Webhook Key. Nhận: "${incomingKey}"`, 'error');
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const smsContent = body.text || body.message || rawContent || "";
    
    // 2. PHÂN TÍCH NỘI DUNG GIAO DỊCH (BIDV)
    // Regex cho số tiền
    const amountMatch = smsContent.match(/(?:Số ti[êềe]n GD|Số tiền|Số tiên|Amount):?\s*[\+\-]?\s*([0-9,.]+)/i);
    const rawAmount = amountMatch ? amountMatch[1].replace(/[,.]/g, '') : "0";
    const amountNum = parseInt(rawAmount);

    // Regex cho nội dung - Ưu tiên các từ khóa "Nội dung" rõ ràng và dừng trước "Ma giao dich"
    const contentMatch = smsContent.match(/(?:Nội dung giao dịch|Nội dung|ND|ND:):?\s*(.+?)(?=\s*(?:M[ãaă]\s*giao\s*d[ịi]ch|Ma giao dich|Ma GD|[\r\n]|$))/i);
    const fullContent = contentMatch ? contentMatch[1].trim() : "";
    
    let usernamePart = "";
    if (fullContent.includes('_')) {
      usernamePart = fullContent.split('_').pop()?.trim().split(' ')[0] || "";
    } else {
      usernamePart = fullContent.split(' ').pop()?.trim() || "";
    }

    // Dự phòng: Nếu usernamePart lấy nhầm sang VND
    if (usernamePart.toUpperCase() === 'VND') {
       const retryMatch = smsContent.match(/WIFI_([a-zA-Z0-9]+)/i);
       if (retryMatch) usernamePart = retryMatch[1];
    }

    if (amountNum <= 0 || !usernamePart || usernamePart.toUpperCase() === 'VND') {
      await logEvent(`Lỗi dữ liệu: Không trích xuất được số tiền (${amountNum}) hoặc username (${usernamePart})`, 'error');
      return NextResponse.json({ success: false, message: 'Data parsing failed' });
    }

    await logEvent(`Đã trích xuất: User: ${usernamePart}, Tiền: ${amountNum.toLocaleString()}đ`, 'info');

    // 3. TÌM GIAO DỊCH PENDING
    const txGroupQuery = query(collectionGroup(db, 'transactions'));
    const snapshot = await getDocs(txGroupQuery);
    
    const targetTxDoc = snapshot.docs.find(d => {
      const data = d.data();
      if (data.status !== 'pending') return false;
      
      const dbAmount = (data.amount || "0").toString().replace(/[,.]/g, '');
      const dbUser = (data.username || "").toString().toLowerCase().trim();
      
      return dbAmount === amountNum.toString() && dbUser === usernamePart.toLowerCase().trim();
    });

    if (!targetTxDoc) {
      await logEvent(`Thất bại: Không tìm thấy GD PENDING khớp với User: ${usernamePart}, Tiền: ${amountNum}. Hệ thống đã kiểm tra ${snapshot.docs.length} giao dịch hiện có.`, 'error');
      return NextResponse.json({ success: false, message: 'Transaction not found in database' });
    }

    const targetTxRef = targetTxDoc.ref;
    const txData = targetTxDoc.data();
    const actualAdminId = targetTxRef.path.split('/')[1];

    // 4. KÍCH HOẠT MIKROTIK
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
      // Tìm ID người dùng trên MikroTik trước khi cập nhật
      const usersRes = await getMikroTikUsers(mtAuth);
      const mtUser = usersRes.success && Array.isArray(usersRes.data) 
        ? usersRes.data.find((u: any) => u.name === txData.username)
        : null;

      if (mtUser) {
        mtResult = await upsertMikroTikUser(mtAuth, {
          '.id': mtUser['.id'],
          name: txData.username, 
          password: txData.password,
          profile: planConfig.mikrotikProfile, 
          comment: expiryStr, 
          disabled: 'false'
        }, true); 
      } else {
        mtResult = await createMikroTikUser({
          ...mtAuth,
          hotspotUser: txData.username, hotspotPass: txData.password,
          profile: planConfig.mikrotikProfile, comment: expiryStr
        });
      }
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

    // 5. CẬP NHẬT
    await updateDoc(targetTxRef, { 
      status: 'success', 
      webhookLog: `Kích hoạt thành công: Hạn dùng ${expiryStr}`,
      activatedAt: serverTimestamp()
    });
    
    const userFsId = txData.username.replace(/[^a-zA-Z0-9]/g, '_');
    const userRef = doc(db, 'admins', actualAdminId, 'hotspot_users', userFsId);
    await setDoc(userRef, {
      username: txData.username, password: txData.password,
      status: 'active', planName: planConfig.name, routerName: routerConfig.name,
      expiredAt: Timestamp.fromDate(expiryDate), updatedAt: serverTimestamp()
    }, { merge: true });

    await logEvent(`[XÁC NHẬN] Kích hoạt thành công: ${txData.username}. Hết hạn: ${expiryStr}`, 'success');
    return NextResponse.json({ success: true, message: `Activated ${txData.username}` });

  } catch (error: any) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
