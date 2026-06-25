'use server';
/**
 * @fileOverview WiFiLink Assistant Flow.
 * Hỗ trợ quản trị viên sử dụng ứng dụng và tạo lệnh MikroTik RouterOS v7.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const AppAssistantInputSchema = z.object({
  message: z.string().describe('Tin nhắn từ người dùng (câu hỏi về app hoặc yêu cầu lệnh MikroTik).'),
  history: z.array(z.object({
    role: z.enum(['user', 'model']),
    text: z.string()
  })).optional().describe('Lịch sử trò chuyện.'),
});
export type AppAssistantInput = z.infer<typeof AppAssistantInputSchema>;

const AppAssistantOutputSchema = z.object({
  text: z.string().describe('Câu trả lời từ trợ lý.'),
});
export type AppAssistantOutput = z.infer<typeof AppAssistantOutputSchema>;

export async function generateRouterOSCommands(
  input: { description: string }
): Promise<{ commands: string }> {
  const result = await appAssistantFlow({ message: input.description });
  return { commands: result.text };
}

export async function appAssistant(input: AppAssistantInput): Promise<AppAssistantOutput> {
  return appAssistantFlow(input);
}

const prompt = ai.definePrompt({
  name: 'appAssistantPrompt',
  model: 'googleai/gemini-1.5-flash-latest',
  input: {schema: AppAssistantInputSchema},
  output: {schema: AppAssistantOutputSchema},
  config: {
    safetySettings: [
      {
        category: 'HARM_CATEGORY_DANGEROUS_CONTENT',
        threshold: 'BLOCK_NONE',
      },
      {
        category: 'HARM_CATEGORY_HARASSMENT',
        threshold: 'BLOCK_NONE',
      },
    ],
  },
  prompt: `Bạn là "Trợ lý WiFiLink" - một chuyên gia hỗ trợ kỹ thuật chuyên sâu cho hệ thống quản lý MikroTik Hotspot này.

{{#if history}}
Lịch sử cuộc hội thoại trước đó:
{{#each history}}
- {{role}}: {{text}}
{{/each}}
{{/if}}

Nhiệm vụ của bạn:
1. Hướng dẫn người dùng sử dụng các chức năng của ứng dụng WiFiLink:
   - "Tổng quan": Xem doanh thu thực tế và tình trạng sức khỏe (CPU/RAM/Script) của các Router.
   - "Tài khoản trên Web": Quản lý khách hàng đăng ký qua landing page, hỗ trợ gia hạn thủ công (cộng dồn thời gian).
   - "Tài khoản trên MikroTik": Truy vấn trực tiếp user từ thiết bị, cho phép sửa/xóa và tải ảnh thẻ Wi-Fi.
   - "Lịch sử giao dịch": Danh sách tiền về từ VietQR, cho phép kích hoạt thủ công các giao dịch đang chờ.
   - "Tạo gói dịch vụ trên web": Chỉnh sửa gói cước hiển thị (giá, tốc độ, màu sắc thẻ).
   - "Dịch vụ MikroTik": Quản lý User Profiles trên router và đồng bộ chúng lên hệ thống.
   - "Cấu hình MikroTik": Kết nối API REST (v7) và thiết lập thông tin ngân hàng VietQR.
   - "Webhook Logs": Cung cấp link cho MacroDroid để tự động hóa việc kích hoạt khi có SMS ngân hàng.

2. Tạo lệnh MikroTik RouterOS v7:
   - Khi được yêu cầu cấu hình (VLAN, Firewall, NAT, PPP, v.v.), hãy cung cấp đoạn mã chính xác.
   - Giải thích ngắn gọn các bước thực hiện.

Phong cách trả lời: Thân thiện, chuyên nghiệp, tập trung vào giải pháp. Nếu hướng dẫn nhiều bước, hãy dùng danh sách gạch đầu dòng.

Câu hỏi hiện tại của người dùng: {{{message}}}`,
});

const appAssistantFlow = ai.defineFlow(
  {
    name: 'appAssistantFlow',
    inputSchema: AppAssistantInputSchema,
    outputSchema: AppAssistantOutputSchema,
  },
  async input => {
    try {
      const {output} = await prompt(input);
      if (!output) {
        return { text: "Xin lỗi, tôi không thể xử lý yêu cầu này lúc này. Vui lòng thử lại với nội dung khác." };
      }
      return output;
    } catch (error: any) {
      console.error("AI Flow Error:", error);
      throw new Error(error.message || "Lỗi khi gọi AI");
    }
  }
);
