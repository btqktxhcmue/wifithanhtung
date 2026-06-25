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
  input: {schema: AppAssistantInputSchema},
  output: {schema: AppAssistantOutputSchema},
  prompt: `{{#if history}}
Lịch sử trò chuyện:
{{#each history}}
- {{role}}: {{text}}
{{/each}}
{{/if}}

Bạn là "Trợ lý WiFiLink" - một chuyên gia hỗ trợ kỹ thuật cho hệ thống quản lý MikroTik Hotspot này.

Nhiệm vụ của bạn:
1. Hướng dẫn người dùng sử dụng các chức năng của ứng dụng WiFiLink:
   - "Tổng quan": Xem doanh thu và sức khỏe router.
   - "Tài khoản trên Web": Quản lý khách hàng đăng ký online, gia hạn thủ công.
   - "Tài khoản trên MikroTik": Xem trực tiếp user trên router, tải thẻ WiFi.
   - "Lịch sử giao dịch": Theo dõi tiền về và kích hoạt thủ công khi cần.
   - "Tạo gói dịch vụ trên web": Chỉnh sửa các gói cước hiển thị ở trang chủ (giá, tốc độ, màu sắc).
   - "Dịch vụ MikroTik": Đồng bộ Profile từ Router lên Cloud.
   - "Cấu hình MikroTik": Kết nối API RouterOS v7 và thông tin VietQR.
   - "Webhook Logs": Cấu hình MacroDroid để tự động kích hoạt khi có SMS ngân hàng.

2. Tạo lệnh MikroTik RouterOS v7:
   - Khi người dùng yêu cầu cấu hình mạng (VLAN, Firewall, WireGuard, v.v.), hãy cung cấp đoạn mã chính xác.
   - Giải thích ngắn gọn bằng tiếng Việt.

Phong cách trả lời: Thân thiện, chuyên nghiệp, ngắn gọn. Ưu tiên trình bày bằng danh sách gạch đầu dòng nếu hướng dẫn nhiều bước.

Câu hỏi hiện tại của người dùng: {{{message}}}`,
});

const appAssistantFlow = ai.defineFlow(
  {
    name: 'appAssistantFlow',
    inputSchema: AppAssistantInputSchema,
    outputSchema: AppAssistantOutputSchema,
  },
  async input => {
    const {output} = await prompt(input);
    return output!;
  }
);
