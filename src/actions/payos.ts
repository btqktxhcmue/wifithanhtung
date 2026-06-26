
'use server';

/**
 * @fileOverview Các hành động tạo link thanh toán qua PayOS Checkout URL.
 */

import crypto from 'crypto';
import { initializeFirebase } from '@/firebase/config';
import { doc, getDoc } from 'firebase/firestore';

export async function createPayOSPaymentLink(params: {
  adminId: string;
  amount: number;
  description: string;
  returnUrl: string;
  cancelUrl: string;
}) {
  const { db } = initializeFirebase();
  
  try {
    const paymentRef = doc(db, 'admins', params.adminId, 'settings', 'payment');
    const snap = await getDoc(paymentRef);
    
    if (!snap.exists()) {
      return { success: false, message: 'Admin chưa cấu hình thông tin thanh toán.' };
    }
    
    const config = snap.data();
    const { payosClientId, payosApiKey, checksumKey } = config;

    // Nếu thiếu Key, trả về để Frontend dùng trang Payment nội bộ (Manual QR)
    if (!payosClientId || !payosApiKey || !checksumKey) {
      return { success: false, useManual: true };
    }

    // PayOS orderCode phải là số nguyên (Int64)
    // Dùng 9 chữ số cuối của timestamp để đảm bảo tính duy nhất tương đối
    const orderCode = Number(Date.now().toString().slice(-9));
    
    const dataToSign = {
      amount: params.amount,
      cancelUrl: params.cancelUrl,
      description: params.description,
      orderCode: orderCode,
      returnUrl: params.returnUrl
    };

    // Tạo chữ ký (Signature) theo chuẩn PayOS
    const sortedData = Object.keys(dataToSign)
      .sort()
      .reduce((obj: any, key: string) => {
        obj[key] = dataToSign[key as keyof typeof dataToSign];
        return obj;
      }, {});

    const queryString = Object.keys(sortedData)
      .map(key => `${key}=${sortedData[key]}`)
      .join('&');

    const signature = crypto.createHmac('sha256', checksumKey).update(queryString).digest('hex');

    const response = await fetch('https://api-merchant.payos.vn/v2/payment-requests', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': payosClientId,
        'x-api-key': payosApiKey,
      },
      body: JSON.stringify({
        ...dataToSign,
        signature
      }),
    });

    const result = await response.json();
    
    if (result.error === 0) {
      return { 
        success: true, 
        checkoutUrl: result.data.checkoutUrl, 
        orderCode 
      };
    } else {
      console.error("PayOS API Error:", result);
      return { success: false, message: result.message };
    }
  } catch (error: any) {
    console.error("PayOS Action Error:", error);
    return { success: false, message: error.message };
  }
}
